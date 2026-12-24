"""Saves stories as one JSON file per day (Indian date) and loads recent ones."""

import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from .models import Story

IST = ZoneInfo("Asia/Kolkata")
DAYS_REMEMBERED = 3


def write_json(path: Path, value) -> None:
    """Write to a temporary file first, so a crash never leaves half a file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(
        json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    os.replace(temporary, path)


def day_file(data: Path, moment: datetime) -> Path:
    return data / "stories" / f"{moment.astimezone(IST):%Y-%m-%d}.json"


def load_recent(data: Path, now: datetime) -> list[Story]:
    stories = []
    for days_ago in range(DAYS_REMEMBERED):
        path = day_file(data, now - timedelta(days=days_ago))
        if path.exists():
            raw = json.loads(path.read_text(encoding="utf-8"))
            stories += [Story.from_dict(s) for s in raw]
    return stories


def save(data: Path, stories: list[Story]) -> None:
    by_file: dict[Path, list[Story]] = {}
    for story in stories:
        by_file.setdefault(day_file(data, story.first_seen), []).append(story)
    for path, group in by_file.items():
        group.sort(key=lambda s: s.lead.date, reverse=True)
        write_json(path, [s.to_dict() for s in group])
