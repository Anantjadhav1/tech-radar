"""Runs one collection: read every source, keep recent news, merge, save."""

import argparse
import sys
import tomllib
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, time, timedelta
from pathlib import Path

import httpx

from . import store
from .dedupe import merge
from .fetch import make_client
from .models import Article, Source
from .projects import find_projects
from .readers import READERS


def load_sources(path: Path) -> list[Source]:
    raw = tomllib.loads(path.read_text(encoding="utf-8"))
    sources = [Source(**s) for s in raw["source"]]
    return [s for s in sources if s.active]


def is_recent(article: Article, now: datetime, hours: int) -> bool:
    """Inside the window. A date in the future is a mistake, so it is refused."""
    latest_possible = article.date
    if article.date.time() == time.min:
        # Some blogs give only the day, which arrives as midnight. The article
        # may have come out at any time that day, so count from the day's end.
        latest_possible += timedelta(days=1)
    return article.date <= now and now - timedelta(hours=hours) <= latest_possible


def describe(error: Exception) -> str:
    return f"{type(error).__name__}: {error}".splitlines()[0]


def read_source(source: Source, client: httpx.Client) -> tuple[list[Article], str]:
    """One broken website must not stop the others, so errors become text."""
    try:
        return READERS[source.kind](source, client), ""
    except Exception as error:
        return [], describe(error)


def collect(sources, client, data: Path, now: datetime, hours: int = 24) -> dict:
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda s: read_source(s, client), sources))

    recent, report = [], []
    for source, (articles, error) in zip(sources, results):
        kept = [a for a in articles if is_recent(a, now, hours)]
        recent += kept
        report.append(
            {
                "id": source.id,
                "name": source.name,
                "ok": not error,
                "error": error,
                "found": len(articles),
                "recent": len(kept),
            }
        )

    projects, projects_error = [], ""
    try:
        projects = find_projects(client, now)
        store.write_json(data / "projects.json", projects)
    except Exception as error:
        # The previous projects.json stays in place.
        projects_error = describe(error)

    stories = store.load_recent(data, now)
    started = merge(recent, stories, now)
    store.save(data, stories)
    status = {
        "finished": now.isoformat(),
        "window_hours": hours,
        "recent_articles": len(recent),
        "new_stories": started,
        "projects": {"ok": not projects_error, "error": projects_error, "found": len(projects)},
        "sources": report,
    }
    store.write_json(data / "status.json", status)
    return status


def report(status: dict) -> int:
    """Print what each source gave. Returns how many failed."""
    for source in status["sources"]:
        result = f"{source['recent']:>3} of {source['found']:>3}"
        print(f"{source['name']:<28}{result if source['ok'] else source['error']}")
    projects = status["projects"]
    print(f"{'GitHub projects':<28}{projects['error'] or projects['found']}")
    print(f"{status['recent_articles']} recent articles, {status['new_stories']} new stories")
    return sum(not s["ok"] for s in status["sources"])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources", type=Path, default=Path("sources.toml"))
    parser.add_argument("--data", type=Path, default=Path("data"))
    parser.add_argument("--hours", type=int, default=24)
    options = parser.parse_args()

    with make_client() as client:
        status = collect(
            load_sources(options.sources),
            client,
            options.data,
            datetime.now(UTC),
            options.hours,
        )
    if report(status) > len(status["sources"]) / 2:
        sys.exit("Most sources failed, so this run cannot be trusted")


if __name__ == "__main__":
    main()
