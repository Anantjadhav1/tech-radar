"""One complete run: collect, explain, build the edition, prepare the website's files."""

import argparse
import sys
import tomllib
from datetime import UTC, datetime
from pathlib import Path

from . import edition, explain
from .collect import collect, load_sources, report
from .fetch import make_client
from .gemini import Gemini, GeminiError
from .page import PageReader
from .publish import publish
from .questions import load_bank


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data"))
    data = parser.parse_args().data

    topics = tomllib.loads(Path("learning.toml").read_text(encoding="utf-8"))["topic"]
    bank = load_bank(Path("questions"))
    started = datetime.now(UTC)
    run = {"started": started.isoformat(), "problems": []}
    serious = []

    with make_client() as client:
        status = collect(load_sources(Path("sources.toml")), client, data, started)
        failed = report(status)
        run |= {
            "sources_ok": len(status["sources"]) - failed,
            "sources_total": len(status["sources"]),
            "new_stories": status["new_stories"],
        }
        run["problems"] += [f"{s['name']}: {s['error']}" for s in status["sources"] if not s["ok"]]
        if failed > len(status["sources"]) / 2:
            serious.append("most news sources failed")

        try:
            gemini = Gemini(data)
            result = explain.run(data, gemini, PageReader(client), started)
            run |= {name: result[name] for name in ("ranked", "explained", "checked", "joined")}
            run["corrections"] = len(result["corrections"])
            run["problems"] += result["problems"]
            for fix in result["corrections"]:
                print(f"Corrected {fix['field']}: {fix['reason']}")

            if edition.is_due(started):
                built = edition.update(data, topics, bank, client, gemini, started)
                run["problems"] += built["problems"]
                if not built["top"]:
                    serious.append("today's edition has no stories")
            run["ai_requests_today"] = gemini.usage["requests"]
        except GeminiError as error:
            serious.append(str(error))

    finished = datetime.now(UTC)
    run["problems"] += serious
    run |= {"seconds": round((finished - started).total_seconds()), "ok": not serious}
    publish(data, topics, bank, run, finished)

    print("\n".join(f"{name}: {value}" for name, value in run.items()))
    if serious:
        # A failed run makes GitHub send an email, which is our alarm.
        sys.exit("This run needs attention: " + "; ".join(serious))


if __name__ == "__main__":
    main()
