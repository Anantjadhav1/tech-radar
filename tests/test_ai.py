"""Tests for the AI steps, using a pretend Gemini that costs no requests."""

import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from radar import gemini as gemini_module
from radar import store
from radar.edition import build, window_start
from radar.explain import TEXT_FIELDS, check, choose, explain, run
from radar.gemini import CHECKER, WRITER, Gemini, GeminiError, read_limit
from radar.models import Article, Story
from radar.page import PageReader
from radar.rank import rank

NOW = datetime(2026, 12, 24, 3, 0, tzinfo=UTC)
LIMIT_PER_DAY = {"error": {"details": [
    {"violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]},
    {"retryDelay": "31s"}]}}


def story(id, title="Nvidia launches Rubin chip", section="", importance=7, **more):
    article = Article("techcrunch", "TechCrunch", "media", title, f"https://a.test/{id}", NOW)
    return Story(id, NOW, [article], section, importance if section else 0, 5, **more)


def explanation(**changes):
    base = {name: f"{name} text" for name in TEXT_FIELDS}
    return {**base, "organisation": "", "event_date": "", "subject": "none", "terms": [],
            "resources": [], **changes}


class FakeGemini:
    """Gives prepared answers in order and remembers the questions."""

    def __init__(self, *answers):
        self.answers, self.asked = list(answers), []

    def ask(self, models, prompt, schema):
        self.asked.append((models, prompt))
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer, models[0]


def real_gemini(monkeypatch, tmp_path, *replies):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(gemini_module.time, "sleep", lambda seconds: None)
    calls = []

    def answer(request):
        calls.append(request)
        reply = replies[min(len(calls), len(replies)) - 1]
        if isinstance(reply, Exception):
            raise reply
        return reply

    return Gemini(tmp_path, httpx.Client(transport=httpx.MockTransport(answer))), calls


def good(value):
    part = {"content": {"parts": [{"text": json.dumps(value)}]}, "finishReason": "STOP"}
    return httpx.Response(200, json={"candidates": [part], "usageMetadata": {"totalTokenCount": 7}})


# --- talking to Gemini ---------------------------------------------------------


def test_busy_model_is_retried_and_requests_are_counted(monkeypatch, tmp_path):
    gemini, calls = real_gemini(monkeypatch, tmp_path, httpx.Response(503), good({"a": 1}))
    assert gemini.ask(WRITER, "q", {}) == ({"a": 1}, WRITER[0])
    assert len(calls) == 2
    assert gemini.usage["requests"] == {WRITER[0]: 1}
    assert "test-key" not in str(calls[0].url)


def test_slow_checker_falls_back_to_the_next_model(monkeypatch, tmp_path):
    slow = httpx.ReadTimeout("slow")
    gemini, _ = real_gemini(monkeypatch, tmp_path, slow, good({"a": 1}))
    assert gemini.ask(CHECKER, "q", {})[1] == CHECKER[1]


def test_daily_limit_stops_immediately(monkeypatch, tmp_path):
    gemini, calls = real_gemini(monkeypatch, tmp_path, httpx.Response(429, json=LIMIT_PER_DAY))
    for _ in range(2):
        with pytest.raises(GeminiError, match="daily free limit"):
            gemini.ask(WRITER, "q", {})
    assert len(calls) == 1


def test_read_limit():
    assert read_limit(LIMIT_PER_DAY) == (32.0, True)
    assert read_limit({"error": {}}) == (30.0, False)


# --- ranking -------------------------------------------------------------------


def ranked(id, same_as="", section="ai"):
    return {"id": id, "section": section, "importance": 7, "relevance": 6, "same_as": same_as}


def test_repeat_is_joined_only_when_headlines_share_words():
    stories = [
        story("a", "Nvidia launches Rubin chip"),
        story("b", "Rubin chip arrives from Nvidia"),
        story("c", "Apple opens Pune store"),
    ]
    answer = {"stories": [ranked("a"), ranked("b", "a"), ranked("c", "a"), ranked("invented")]}
    assert rank(stories, FakeGemini(answer)) == 3
    assert [s.id for s in stories] == ["a", "c"]
    assert len(stories[0].articles) == 2


def test_two_stories_pointing_at_each_other_leave_one():
    stories = [story("a"), story("b")]
    rank(stories, FakeGemini({"stories": [ranked("a", "b"), ranked("b", "a")]}))
    assert len(stories) == 1


def test_sorted_stories_are_not_asked_about_again():
    gemini = FakeGemini()
    assert rank([story("a", section="ai")], gemini) == 0
    assert gemini.asked == []


# --- explaining and checking ---------------------------------------------------


def test_ai_cannot_add_its_own_link_or_date():
    s = story("a", section="ai")
    links = ["https://github.com/x/y"]
    explain(s, "text", links, FakeGemini(explanation(resources=[1, 0, 9], event_date="last week")))
    assert s.explanation["resources"] == links
    assert s.explanation["event_date"] == ""


def test_checker_corrections_are_applied_but_never_empty_the_story():
    s = story("a", section="ai", explanation=explanation())
    problems = [
        {"id": "a", "field": "real_use", "reason": "invented", "corrected": ""},
        {"id": "a", "field": "what_happened", "reason": "unsure", "corrected": ""},
        {"id": "zzz", "field": "real_use", "reason": "?", "corrected": "?"},
    ]
    assert len(check({"a": "source"}, [s], FakeGemini({"problems": problems}))) == 1
    assert (s.explanation["real_use"], s.corrections) == ("", 1)
    assert s.explanation["what_happened"] == "what_happened text"
    assert s.checked_by == CHECKER[0]


def test_choose_skips_minor_old_and_finished_stories():
    old = story("old", section="ai")
    old.first_seen = NOW - timedelta(hours=40)
    stories = [
        story("good", section="ai"),
        story("minor", section="ai", importance=2),
        story("other", section="other"),
        story("done", section="ai", checked_by="x"),
        story("unreadable", section="ai", basis="none"),
        old,
    ]
    assert [s.id for s in choose(stories, NOW, 8)] == ["good"]


def website(pages):
    def answer(request):
        page = pages.get(request.url.path)
        if page is None:
            return httpx.Response(404)
        return httpx.Response(200, text=page, headers={"content-type": "text/html"})

    return PageReader(httpx.Client(transport=httpx.MockTransport(answer)))


ARTICLE = "<html><body><article>" + "<p>Nvidia launched the Rubin chip today in San Jose.</p>" * 10 + (
    '<a href="https://github.com/nvidia/rubin">code</a></article></body></html>')


def test_robots_txt_is_respected():
    reader = website({"/robots.txt": "User-agent: *\nDisallow: /private", "/private/1": ARTICLE, "/1": ARTICLE})
    assert reader.read("https://a.test/private/1").text == ""
    page = reader.read("https://a.test/1")
    assert "Rubin chip" in page.text
    assert page.links == ["https://github.com/nvidia/rubin"]


def test_failed_check_is_retried_next_run_without_explaining_twice(tmp_path):
    store.save(tmp_path, [story("a"), story("b", "Quiet news item here")])
    reader = website({"/a": ARTICLE})
    first = FakeGemini({"stories": [ranked("a"), ranked("b")]}, explanation(), GeminiError("busy"))
    result = run(tmp_path, first, reader, NOW, 8)
    assert (result["explained"], result["checked"]) == (1, 0)
    assert {s.id: s.basis for s in store.load_recent(tmp_path, NOW)} == {"a": "article", "b": "none"}

    second = FakeGemini({"problems": []})
    result = run(tmp_path, second, reader, NOW, 8)
    assert (result["explained"], result["checked"]) == (0, 1)


# --- the edition ---------------------------------------------------------------

LEARN = {"topic_id": "docker", "why_learn": "w", "prerequisites": "p", "task": "t", "minutes": 30,
         "facts": ["1", "2", "3"], "question": "q", "trend": "t", "closing_line": "c"}
TOPICS = [{"id": "docker", "name": "Docker", "subject": "Cloud", "url": "https://docs.docker.com/"},
          {"id": "dns", "name": "DNS", "subject": "Networks", "url": "https://dns.test/"}]


def test_edition_has_no_repeats_and_rotates_topics(tmp_path):
    stories = [story(f"ai{i}", section="ai", explanation=explanation()) for i in range(8)]
    stories += [story("dev", section="developer", explanation=explanation())]
    store.save(tmp_path, stories)
    edition = build(tmp_path, TOPICS, None, FakeGemini(dict(LEARN)), NOW)
    top = [s["id"] for s in edition["top"]]
    more = [s["id"] for group in edition["sections"].values() for s in group]
    assert len(top) == 5 and "dev" in top, "at most four from one section"
    assert len(more) == 3 and not set(top) & set(more)
    assert edition["learning"]["topic"]["id"] == "docker"

    tomorrow = NOW + timedelta(hours=24)
    late = story("new", section="ai", explanation=explanation())
    late.first_seen = tomorrow - timedelta(hours=1)
    store.save(tmp_path, [late])
    edition = build(tmp_path, TOPICS, None, FakeGemini(dict(LEARN)), tomorrow)
    assert [s["id"] for s in edition["top"]] == ["new"], "yesterday's stories are not repeated"
    assert edition["learning"]["topic"]["id"] == "dns", "docker was used yesterday"


def test_quiet_day_still_builds(tmp_path):
    from radar.preview import to_markdown

    edition = build(tmp_path, TOPICS, None, FakeGemini(), NOW)
    assert "No significant update." in to_markdown(edition)


def test_window_continues_from_the_last_edition():
    last = {"window_end": (NOW - timedelta(hours=26)).isoformat()}
    assert window_start([last], NOW) == NOW - timedelta(hours=26)
    assert window_start([], NOW) == NOW - timedelta(hours=24)
