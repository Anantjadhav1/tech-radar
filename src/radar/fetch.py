"""Downloads pages politely: one shared client, a time limit and a few retries."""

import time

import httpx

RETRY_STATUSES = {429, 500, 502, 503, 504}
ATTEMPTS = 3


def make_client() -> httpx.Client:
    return httpx.Client(
        timeout=20,
        follow_redirects=True,
        headers={"User-Agent": "tech-radar/0.1 (RSS reader)"},
    )


def get(
    client: httpx.Client,
    url: str,
    params: dict | None = None,
    headers: dict | None = None,
) -> httpx.Response:
    """Fetch a URL, retrying problems that usually go away by themselves."""
    for attempt in range(1, ATTEMPTS + 1):
        last_try = attempt == ATTEMPTS
        try:
            response = client.get(url, params=params, headers=headers)
        except httpx.TransportError:
            if last_try:
                raise
        else:
            if response.status_code not in RETRY_STATUSES or last_try:
                response.raise_for_status()
                return response
        time.sleep(2**attempt)
    raise AssertionError("unreachable")
