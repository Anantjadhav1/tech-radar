"""Finds new open-source projects that developers are starring quickly.

GitHub has no official "trending" address, so this asks its search API for
projects created in the last 30 days and works out stars per day.
"""

import os
from datetime import datetime, timedelta

import httpx

from .fetch import get

SEARCH = "https://api.github.com/search/repositories"
MAX_AGE_DAYS = 30
MIN_STARS = 300


def find_projects(client: httpx.Client, now: datetime) -> list[dict]:
    since = (now - timedelta(days=MAX_AGE_DAYS)).date()
    # A token is optional; GitHub Actions provides one with higher limits.
    token = os.environ.get("GITHUB_TOKEN")
    page = get(
        client,
        SEARCH,
        params={
            "q": f"created:>={since} stars:>={MIN_STARS} archived:false",
            "sort": "stars",
            "per_page": 50,
        },
        headers={"Authorization": f"Bearer {token}"} if token else None,
    )

    projects = []
    for repo in page.json()["items"]:
        created = datetime.fromisoformat(repo["created_at"])
        age = max((now - created) / timedelta(days=1), 1)
        projects.append(
            {
                "name": repo["full_name"],
                "url": repo["html_url"],
                "description": repo["description"] or "",
                "language": repo["language"] or "",
                "license": (repo["license"] or {}).get("spdx_id", ""),
                "stars": repo["stargazers_count"],
                "stars_per_day": round(repo["stargazers_count"] / age),
                "created": repo["created_at"],
                "last_push": repo["pushed_at"],
            }
        )
    return sorted(projects, key=lambda p: p["stars_per_day"], reverse=True)
