import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from radar import fetch, store
from radar.collect import collect, is_recent, load_sources
from radar.dedupe import canonical_url, merge, rare_words, similarity
from radar.models import Article, Source
from radar.projects import find_projects
from radar.readers import clean_text, read_hackernews, read_hf_papers, read_rss

NOW = datetime(2026, 12, 24, 3, 0, tzinfo=UTC)


def article(title, url, source="techcrunch", trust="media", hours_ago=1, **more):
    return Article(source, source, trust, title, url, NOW - timedelta(hours=hours_ago), **more)


def client_for(pages):
    """A pretend internet: address -> text, JSON-able value or status code."""

    def answer(request):
        page = pages[str(request.url).split("?")[0]]
        if isinstance(page, int):
            return httpx.Response(page)
        if isinstance(page, str):
            return httpx.Response(200, text=page)
        return httpx.Response(200, json=page)

    return httpx.Client(transport=httpx.MockTransport(answer))


def rss(*items):
    body = "".join(
        f"<item><title>{t}</title><link>{u}</link>{d}<description>{s}</description></item>"
        for t, u, d, s in items
    )
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>{body}</channel></rss>'


FEED = Source("a", "A", "rss", "media", "https://a.test/feed")


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch):
    monkeypatch.setattr(fetch.time, "sleep", lambda seconds: None)


# --- reading -----------------------------------------------------------------


def test_rss_converts_indian_time_to_utc_and_cleans_html():
    page = rss(
        ("AT&amp;amp;T news", "https://a.test/1",
         "<pubDate>Thu, 24 Dec 2026 07:30:00 +0530</pubDate>", "&lt;p&gt;Hello  &lt;b&gt;you&lt;/b&gt;&lt;/p&gt;")
    )
    [found] = read_rss(FEED, client_for({FEED.url: page}))
    assert found.date == datetime(2026, 12, 24, 2, 0, tzinfo=UTC)
    assert (found.title, found.summary) == ("AT&T news", "Hello you")


def test_rss_skips_entries_without_a_publication_date():
    page = rss(
        ("Dated", "https://a.test/1", "<pubDate>Thu, 24 Dec 2026 01:00:00 GMT</pubDate>", ""),
        ("Undated", "https://a.test/2", "", ""),
    )
    assert [a.title for a in read_rss(FEED, client_for({FEED.url: page}))] == ["Dated"]


def test_web_page_instead_of_feed_is_an_error():
    with pytest.raises(ValueError):
        read_rss(FEED, client_for({FEED.url: "<html><body>Please log in<br></body>"}))


def test_hackernews_drops_old_unpopular_and_linkless_posts():
    base = "https://hn.test"
    posts = {
        1: {"title": "Good", "url": "https://x.test/1", "score": 300},
        2: {"title": "Unpopular", "url": "https://x.test/2", "score": 5},
        3: {"title": "Classic essay (2019)", "url": "https://x.test/3", "score": 300},
        4: {"title": "Ask HN: anything?", "score": 300},
    }
    pages = {f"{base}/topstories.json": [1, 2, 3, 4, 5]}
    for number, post in posts.items():
        pages[f"{base}/item/{number}.json"] = {**post, "time": int(NOW.timestamp())}
    # A deleted post is the JSON word null.
    pages[f"{base}/item/5.json"] = "null"
    [found] = read_hackernews(Source("hn", "HN", "hackernews", "signal", base), client_for(pages))
    assert (found.title, found.popularity, found.date_kind) == ("Good", 300, "listed")


def test_papers_link_to_arxiv():
    url = "https://hf.test/papers"
    page = [{"publishedAt": "2026-12-23T00:00:00.000Z",
             "paper": {"id": "2612.01234", "title": "A\n paper", "upvotes": 9}}]
    [found] = read_hf_papers(Source("hf", "HF", "hf_papers", "signal", url), client_for({url: page}))
    assert (found.url, found.title) == ("https://arxiv.org/abs/2612.01234", "A paper")


def test_long_text_is_cut_at_a_word():
    assert clean_text("one two three", 9) == "one two…"


def test_busy_site_is_retried_then_succeeds():
    answers = iter([httpx.Response(503), httpx.Response(200, text="ok")])
    client = httpx.Client(transport=httpx.MockTransport(lambda request: next(answers)))
    assert fetch.get(client, "https://a.test").text == "ok"


def test_missing_page_is_not_retried():
    calls = []
    client = httpx.Client(
        transport=httpx.MockTransport(lambda r: calls.append(r) or httpx.Response(404))
    )
    with pytest.raises(httpx.HTTPStatusError):
        fetch.get(client, "https://a.test")
    assert len(calls) == 1


# --- dates -------------------------------------------------------------------


@pytest.mark.parametrize("hours_ago, expected", [(0, True), (24, True), (24.01, False), (-1, False)])
def test_only_the_last_24_hours_count(hours_ago, expected):
    assert is_recent(article("t", "https://a.test", hours_ago=hours_ago), NOW, 24) is expected


def test_date_without_a_time_counts_from_the_end_of_that_day():
    midnight = article("t", "https://a.test", hours_ago=0)
    midnight.date = datetime(2026, 12, 23, 0, 0, tzinfo=UTC)  # 27 hours before NOW
    assert is_recent(midnight, NOW, 24)
    midnight.date -= timedelta(days=1)
    assert not is_recent(midnight, NOW, 24)


# --- merging duplicates --------------------------------------------------------


def test_tracking_codes_do_not_make_a_new_address():
    assert canonical_url("https://www.a.test/post/?utm_source=x&id=7#top") == canonical_url(
        "http://a.test/post?id=7"
    )
    assert canonical_url("https://a.test/?id=7") != canonical_url("https://a.test/?id=8")


@pytest.mark.parametrize(
    "first, second, same",
    [
        ("Nvidia launches Rubin Ultra AI chip for data centers",
         "Nvidia's new Rubin Ultra AI chip launches in data centers", True),
        ("Python 3.14 release candidate is available", "Python 3.15 release candidate is available", False),
        ("Google releases Gemma for phones", "Google faces antitrust ruling in Europe", False),
        ("Weekly roundup", "Weekly news", False),
    ],
)
def test_same_event(first, second, same):
    assert (similarity(first, second) >= 0.5) is same


# Real headlines from 24 December 2026.
REAL_TITLES = [
    "Precision Engineering Startup Five Lasercut Bags ₹20 Cr To Bolster Manufacturing",
    "Five Lasercut raises Rs 20 Cr led by Negen Capital",
    "Sarvam’s FY26 Net Loss Widens To ₹366 Cr As GPU Costs Surge",
    "Sarvam AI posts Rs 45 Cr revenue in FY26, losses widen to Rs 366 Cr",
    "Bounce raises $27 Mn led by Sofina, Eicher Motors joins the round",
    "Bounce bags $27M from Sofina, Eicher Motors and others",
    "Ather Revs Up In 2026, The AI Funding Boom & More",
    "Ather Has Left Ola Behind, But Is It Out Of The Woods?",
    "Swara Baby Products crosses Rs 400 Cr revenue in Q2 FY27, profit rises 35%",
    "INDmoney's operating revenue grows 63% to Rs 269 Cr in FY26",
]


def test_same_news_in_different_words():
    rare = rare_words(REAL_TITLES)
    pairs = {
        (i, j)
        for i in range(len(REAL_TITLES))
        for j in range(i + 1, len(REAL_TITLES))
        if similarity(REAL_TITLES[i], REAL_TITLES[j], rare) >= 0.5
    }
    assert pairs == {(0, 1), (2, 3), (4, 5)}


def test_support_labels():
    title = "Nvidia launches Rubin Ultra AI chip"
    stories = []
    merge([article(title, "https://a.test/1")], stories, NOW)
    assert stories[0].support == "single"
    merge([article(title, "https://hn.test/1", "hn", "signal")], stories, NOW)
    assert stories[0].support == "single", "Hacker News is not confirmation"
    merge([article(title, "https://b.test/1", "verge")], stories, NOW)
    assert stories[0].support == "multiple"
    merge([article(title, "https://nvidia.test/1", "nvidia", "official")], stories, NOW)
    assert stories[0].support == "official"
    assert stories[0].lead.source_id == "nvidia"
    assert len(stories) == 1


# --- a whole run -------------------------------------------------------------


def test_second_run_adds_nothing_and_broken_source_is_reported(tmp_path):
    date = "<pubDate>Thu, 24 Dec 2026 01:00:00 GMT</pubDate>"
    broken = Source("b", "B", "rss", "media", "https://b.test/feed")
    client = client_for({FEED.url: rss(("Big news today here", "https://a.test/1", date, "")), broken.url: 500})

    first = collect([FEED, broken], client, tmp_path, NOW)
    second = collect([FEED, broken], client, tmp_path, NOW + timedelta(hours=2))

    assert (first["new_stories"], second["new_stories"]) == (1, 0)
    assert [s["ok"] for s in first["sources"]] == [True, False]
    [saved] = json.loads((tmp_path / "stories" / "2026-12-24.json").read_text())
    assert len(saved["articles"]) == 1


def test_projects_are_ranked_by_stars_per_day():
    base = {"archived": False, "fork": False, "description": "d", "language": "C",
            "license": {"spdx_id": "MIT"}, "pushed_at": "2026-12-23T00:00:00Z"}
    old = {**base, "full_name": "x/old", "html_url": "https://github.com/x/old",
           "stargazers_count": 1000, "created_at": "2026-12-04T03:00:00Z"}
    new = {**base, "full_name": "x/new", "html_url": "https://github.com/x/new",
           "stargazers_count": 600, "created_at": "2026-12-22T03:00:00Z", "license": None}
    client = client_for({"https://api.github.com/search/repositories": {"items": [old, new]}})
    found = find_projects(client, NOW)
    assert [(p["name"], p["stars_per_day"], p["license"]) for p in found] == [
        ("x/new", 300, ""), ("x/old", 50, "MIT")]


def test_story_is_filed_under_the_indian_date(tmp_path):
    late_evening_utc = datetime(2026, 12, 24, 19, 0, tzinfo=UTC)
    assert store.day_file(tmp_path, late_evening_utc).name == "2026-12-25.json"


def test_source_list_is_valid():
    from pathlib import Path

    from radar.readers import READERS

    sources = load_sources(Path(__file__).parent.parent / "sources.toml")
    assert len({s.id for s in sources}) == len(sources)
    assert all(s.kind in READERS and s.trust in {"official", "media", "signal"} for s in sources)
