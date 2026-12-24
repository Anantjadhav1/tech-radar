"""Writes the small files the website reads, and trims old data."""

import json
from datetime import datetime, timedelta
from pathlib import Path

from . import store

LIVE_WINDOW = timedelta(hours=48)
LIVE_MIN_SCORE = 3.5
RUNS_KEPT = 60
KEEP_EVERYTHING_DAYS = 4


def read(path: Path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def live_stories(data: Path, now: datetime) -> list[dict]:
    """Every sorted story of the last two days, newest first."""
    stories = [
        s
        for s in store.load_recent(data, now)
        if s.section not in ("", "other")
        and s.score >= LIVE_MIN_SCORE
        and now - s.first_seen <= LIVE_WINDOW
    ]
    stories.sort(key=lambda s: (s.first_seen, s.score), reverse=True)
    return [s.to_dict() for s in stories]


def trim(data: Path, now: datetime) -> None:
    """In older days keep only explained stories, so the repository stays small."""
    oldest_full_day = f"{(now - timedelta(days=KEEP_EVERYTHING_DAYS)).astimezone(store.IST):%Y-%m-%d}"
    for path in (data / "stories").glob("????-??-??.json"):
        if path.stem < oldest_full_day:
            stories = read(path, [])
            kept = [s for s in stories if s["explanation"]]
            if len(kept) < len(stories):
                store.write_json(path, kept)


def search_list(data: Path) -> list[dict]:
    """One short line for every explained story, for the search box."""
    lines = []
    for path in sorted((data / "stories").glob("????-??-??.json"), reverse=True):
        for story in read(path, []):
            if story["explanation"]:
                lines.append(
                    {
                        "id": story["id"],
                        "day": path.stem,
                        "section": story["section"],
                        "headline": story["explanation"]["headline"],
                        "organisation": story["explanation"]["organisation"],
                    }
                )
    return lines


def publish(data: Path, bank: dict, run: dict, now: datetime) -> None:
    trim(data, now)
    runs = [run, *read(data / "runs.json", [])][:RUNS_KEPT]
    store.write_json(data / "runs.json", runs)
    store.write_json(data / "live.json", live_stories(data, now))
    store.write_json(data / "search.json", search_list(data))
    store.write_json(data / "questions.json", [q for track in bank.values() for q in track])
    editions = sorted((p.stem for p in (data / "editions").glob("????-??-??.json")), reverse=True)
    store.write_json(data / "index.json", {"updated": now.isoformat(), "editions": editions})
