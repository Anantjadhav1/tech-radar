"""One reader per kind of source. Each turns a website's format into Articles."""

import calendar
import html
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

import feedparser
import httpx

from .fetch import get
from .models import LISTED, Article, Source

SUMMARY_LIMIT = 600
HN_STORIES = 100
HN_MIN_POINTS = 100


def clean_text(raw: str, limit: int | None = None) -> str:
    """Remove HTML tags and extra spaces; shorten at a word if asked."""
    text = html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    text = re.sub(r"\s+", " ", text).strip()
    if limit and len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0] + "…"
    return text


def make_article(source: Source, **values) -> Article:
    return Article(
        source_id=source.id, source_name=source.name, trust=source.trust, **values
    )


def read_rss(source: Source, client: httpx.Client) -> list[Article]:
    feed = feedparser.parse(get(client, source.url).content)
    if not feed.entries and feed.bozo:
        raise ValueError(f"not a readable feed: {feed.bozo_exception}")

    articles = []
    for entry in feed.entries:
        # Only a real publication date will do. "Updated" would make an old,
        # freshly edited article look new.
        published = entry.get("published_parsed")
        title = clean_text(entry.get("title", ""))
        link = entry.get("link", "")
        if not (published and title and link.startswith(("http://", "https://"))):
            continue
        articles.append(
            make_article(
                source,
                title=title,
                url=link,
                # feedparser gives UTC, so timegm (not mktime) is the right inverse.
                date=datetime.fromtimestamp(calendar.timegm(published), UTC),
                summary=clean_text(entry.get("summary", ""), SUMMARY_LIMIT),
            )
        )
    if feed.entries and not articles:
        raise ValueError("no entry has a title, link and publication date")
    return articles


def read_hackernews(source: Source, client: httpx.Client) -> list[Article]:
    ids = get(client, f"{source.url}/topstories.json").json()[:HN_STORIES]
    with ThreadPoolExecutor(max_workers=8) as pool:
        items = pool.map(
            lambda i: get(client, f"{source.url}/item/{i}.json").json(), ids
        )
        items = [i for i in items if i]

    articles = []
    for item in items:
        # No link means a question or discussion. "(2019)" marks an old article.
        if not item.get("url") or item.get("score", 0) < HN_MIN_POINTS:
            continue
        posted = datetime.fromtimestamp(item["time"], UTC)
        year = re.search(r"\((\d{4})\)\s*$", item["title"])
        if year and int(year[1]) < posted.year:
            continue
        articles.append(
            make_article(
                source,
                title=clean_text(item["title"]),
                url=item["url"],
                date=posted,
                date_kind=LISTED,
                popularity=item["score"],
            )
        )
    return articles


def read_hf_papers(source: Source, client: httpx.Client) -> list[Article]:
    """arXiv papers that the Hugging Face community picked for the day."""
    articles = []
    for item in get(client, source.url, params={"limit": 50}).json():
        paper = item["paper"]
        listed = paper.get("submittedOnDailyAt") or item["publishedAt"]
        articles.append(
            make_article(
                source,
                title=clean_text(paper["title"]),
                url=f"https://arxiv.org/abs/{paper['id']}",
                date=datetime.fromisoformat(listed).astimezone(UTC),
                date_kind=LISTED,
                summary=clean_text(paper.get("summary", ""), SUMMARY_LIMIT),
                popularity=paper.get("upvotes", 0),
            )
        )
    return articles


READERS = {
    "rss": read_rss,
    "hackernews": read_hackernews,
    "hf_papers": read_hf_papers,
}
