"""Picks seven interview questions a day, one from each track, from questions/*.toml."""

import tomllib
from datetime import date
from pathlib import Path

TRACKS = ["dsa", "python", "oop", "databases", "systems", "ml", "engineering"]
FIRST_DAY = date(2026, 12, 24)


def load_bank(folder: Path) -> dict[str, list[dict]]:
    bank = {}
    for track in TRACKS:
        raw = tomllib.loads((folder / f"{track}.toml").read_text(encoding="utf-8"))
        bank[track] = [
            {"id": f"{track}-{number}", "track": track, **question}
            for number, question in enumerate(raw["question"], 1)
        ]
    return bank


def pick(bank: dict[str, list[dict]], day: date) -> list[str]:
    """Go through every track in order, then start again as revision."""
    number = (day - FIRST_DAY).days
    return [questions[number % len(questions)]["id"] for questions in bank.values()]
