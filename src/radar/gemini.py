"""Talks to Google's Gemini AI while staying inside its free limits.

Every answer is forced into a JSON shape we choose, so the rest of the program
never has to guess what the AI meant.
"""

import json
import os
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx

from .store import write_json

API = "https://generativelanguage.googleapis.com/v1beta/models"

# The small model is quick and has a large free allowance, so it does the
# writing. The bigger ones allow only a few requests a day, so they only check.
WRITER = ["gemini-3.5-flash-lite"]
CHECKER = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.8-flash"]

# Our own ceilings, a little under the free limits, and the wait between calls.
DAILY_REQUESTS = {"gemini-3.5-flash-lite": 450}
OTHER_DAILY_REQUESTS = 18
SECONDS_BETWEEN = {"gemini-3.5-flash-lite": 4.5}
OTHER_SECONDS_BETWEEN = 13

ATTEMPTS = 4


class GeminiError(Exception):
    """No model could answer."""


class Gemini:
    def __init__(self, data: Path, client: httpx.Client | None = None):
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not key:
            raise GeminiError("GEMINI_API_KEY is not set. See the README.")
        self.client = client or httpx.Client(timeout=90)
        # Sent as a header, because addresses often end up in logs.
        self.headers = {"x-goog-api-key": key}
        self.usage_file = data / "ai_usage.json"
        self.last_call: dict[str, float] = {}
        self.unavailable: dict[str, str] = {}
        self.usage = self._load_usage()

    def _load_usage(self) -> dict:
        # Google resets the daily limits at midnight in California.
        today = f"{datetime.now(ZoneInfo('America/Los_Angeles')):%Y-%m-%d}"
        if self.usage_file.exists():
            saved = json.loads(self.usage_file.read_text(encoding="utf-8"))
            if saved["day"] == today:
                return saved
        return {"day": today, "requests": {}, "tokens": 0}

    def ask(self, models: list[str], prompt: str, schema: dict) -> tuple[dict, str]:
        """Try each model in turn. Returns the answer and the model that gave it."""
        for model in models:
            used = self.usage["requests"].get(model, 0)
            if used >= DAILY_REQUESTS.get(model, OTHER_DAILY_REQUESTS):
                self.unavailable[model] = "our own daily limit reached"
            if model in self.unavailable:
                continue
            answer = self._ask_one(model, prompt, schema)
            if answer is not None:
                return answer, model
        reasons = [f"{m}: {self.unavailable.get(m, 'unreadable answer')}" for m in models]
        raise GeminiError("; ".join(reasons))

    def _ask_one(self, model: str, prompt: str, schema: dict) -> dict | None:
        problem = ""
        for attempt in range(ATTEMPTS):
            self._wait_for_turn(model)
            try:
                response = self.client.post(
                    f"{API}/{model}:generateContent",
                    headers=self.headers,
                    json={
                        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                        "generationConfig": {
                            "responseMimeType": "application/json",
                            "responseJsonSchema": schema,
                        },
                    },
                )
            except httpx.TimeoutException:
                # A model this slow will be slow again, so move to the next one.
                problem = "no answer in time"
                break
            except httpx.TransportError as error:
                problem = type(error).__name__
                continue

            if response.status_code == 200:
                answer = self._read_answer(model, response.json())
                if answer is not None or attempt > 0:
                    # Twice unreadable is about this question, not the model, so
                    # the model stays available for the next one.
                    return answer
            elif response.status_code == 429:
                delay, daily = read_limit(response.json())
                problem = "daily free limit reached" if daily else "too many requests"
                if daily:
                    break
                time.sleep(delay)
            elif response.status_code >= 500:
                problem = f"busy ({response.status_code})"
                time.sleep(5 * 2**attempt)
            else:
                # A mistake in our request: trying again cannot help.
                message = response.json().get("error", {}).get("message", "")
                raise RuntimeError(f"Gemini refused: {response.status_code} {message}")
        self.unavailable[model] = problem
        return None

    def _wait_for_turn(self, model: str) -> None:
        gap = SECONDS_BETWEEN.get(model, OTHER_SECONDS_BETWEEN)
        wait = self.last_call.get(model, -gap) + gap - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        self.last_call[model] = time.monotonic()

    def _read_answer(self, model: str, body: dict) -> dict | None:
        requests = self.usage["requests"]
        requests[model] = requests.get(model, 0) + 1
        self.usage["tokens"] += body.get("usageMetadata", {}).get("totalTokenCount", 0)
        write_json(self.usage_file, self.usage)
        try:
            candidate = body["candidates"][0]
            if candidate.get("finishReason") != "STOP":
                return None
            return json.loads("".join(p.get("text", "") for p in candidate["content"]["parts"]))
        except (KeyError, IndexError, ValueError):
            return None


def read_limit(body: dict) -> tuple[float, bool]:
    """From a "too many requests" reply: seconds to wait, and whether it is daily."""
    delay, daily = 30.0, False
    for detail in body.get("error", {}).get("details", []):
        if "retryDelay" in detail:
            delay = float(detail["retryDelay"].rstrip("s")) + 1
        for violation in detail.get("violations", []):
            daily = daily or "PerDay" in violation.get("quotaId", "")
    return min(delay, 65), daily
