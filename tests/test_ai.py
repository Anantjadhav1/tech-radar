"""Tests for the AI steps, using a pretend Gemini that costs no requests."""

import json
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest

from radar import gemini as gemini_module
from radar import store
from radar.edition import is_due, update, window_start
from radar.explain import TEXT_FIELDS, check, choose, event_date, explain, name_capitals, run
from radar.gemini import CHECKER, WRITER, Gemini, GeminiError, read_limit
from radar.models import Article, Story
from radar.page import PageReader
from radar.publish import publish
from radar.rank import join_repeats, rank

NOW = datetime(2026, 12, 24, 3, 0, tzinfo=UTC)
LIMIT_PER_DAY = {"error": {"details": [
    {"violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]},
    {"retryDelay": "31s"}]}}


def story(id, title="Nvidia launches Rubin chip", section="", importance=7, **more):
    article = Article("techcrunch", "TechCrunch", "media", title, f"https://a.test/{id}", NOW)
    return Story(id, NOW, [article], section, importance if section else 0, 5, **more)


def explanation(**changes):
    base = {name: f"{name} text" for name in TEXT_FIELDS}
    return {**base, "organisation": "", "event_date": "", "terms": [], "resources": [],
            **changes}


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


def test_explained_repeats_are_joined_only_for_the_same_organisation():
    sarvam = {"organisation": "Sarvam AI"}
    stories = [
        story("a", "Sarvam posts results", "business", 5, explanation=explanation(**sarvam)),
        story("b", "Steep compute bill", "business", 4, explanation=explanation(**sarvam)),
        story("c", "Other news", "business", explanation=explanation(organisation="Bounce")),
    ]
    pairs = [{"id": "a", "same_as": "b"}, {"id": "b", "same_as": "a"}, {"id": "c", "same_as": "a"}]
    assert join_repeats(stories, list(stories), FakeGemini({"repeats": pairs})) == 1
    assert [s.id for s in stories] == ["a", "c"]
    assert len(stories[0].articles) == 2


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


def test_sections_take_turns():
    stories = [story(f"ai{i}", section="ai", importance=8) for i in range(3)]
    stories += [story("car", section="inventions"), story("fund", section="business", importance=4)]
    assert [s.id for s in choose(stories, NOW, 4)] == ["ai0", "car", "fund", "ai1"]


@pytest.mark.parametrize(
    "claimed, text, expected",
    [
        ("2024-12-17", "On December 17 the team", "2026-12-17"),
        ("2026-12-30", "On December 30 the team", "2025-12-30"),
        ("2024-12-17", "In December 2024 the team", "2024-12-17"),
        ("2027-03-01", "It ships on 1 March 2027", ""),
        ("2026-12-23", "Announced today", ""),
        ("last week", "", ""),
    ],
)
def test_event_date_never_trusts_a_guessed_year(claimed, text, expected):
    header = "Headline: x\nDate of the article: 2026-12-23\n\n"
    assert event_date(claimed, header + text, date(2026, 12, 23)) == expected


def test_event_date_is_dropped_when_an_older_article_joins(tmp_path):
    late, good = (
        story(id, section="ai", explanation=explanation(event_date=day), checked_by="x")
        for id, day in (("late", "2026-12-24"), ("good", "2026-12-20"))
    )
    late.articles.append(replace(late.lead, date=NOW - timedelta(days=1)))
    store.save(tmp_path, [late, good])
    run(tmp_path, FakeGemini(), None, NOW)
    dates = {s.id: s.explanation["event_date"] for s in store.load_recent(tmp_path, NOW)}
    assert dates == {"late": "", "good": "2026-12-20"}


def test_names_in_a_headline_get_their_capitals_back():
    text = "Headline: IT Ministry Seeks Rules\n\nThe rules ask that WhatsApp opens up. In Japan, KFC and gVisor agree, but it waits."
    assert name_capitals("Kfc and whatsapp in Japan face rules", text) == "KFC and WhatsApp in Japan face rules"
    assert name_capitals("It seeks gVisor rules", text) == "It seeks gVisor rules"


def website(pages):
    def answer(request):
        page = pages.get(request.url.path)
        if page is None:
            return httpx.Response(404)
        return httpx.Response(200, text=page, headers={"content-type": "text/html"})

    return PageReader(httpx.Client(transport=httpx.MockTransport(answer)))


ARTICLE = "<html><body><article>" + "<p>Nvidia launched the Rubin chip today in San Jose.</p>" * 10 + (
    '<a href="https://github.com/nvidia/rubin">code</a>'
    '<a href="https://github.com/nvidia/rubin.git">clone</a></article></body></html>')


def test_robots_txt_is_respected():
    reader = website({"/robots.txt": "User-agent: *\nDisallow: /private", "/private/1": ARTICLE, "/1": ARTICLE})
    assert reader.read("https://a.test/private/1").text == ""
    page = reader.read("https://a.test/1")
    assert "Rubin chip" in page.text
    assert page.links == ["https://github.com/nvidia/rubin"], "the .git address is the same link"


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

def make_edition(data, gemini, now):
    result = update(data, None, gemini, now)
    day = now.astimezone(store.IST).date()
    return result, json.loads((data / "editions" / f"{day}.json").read_text())


def test_edition_has_no_repeats(tmp_path):
    stories = [story(f"ai{i}", section="ai", explanation=explanation()) for i in range(8)]
    stories += [story("dev", section="developer", explanation=explanation())]
    store.save(tmp_path, stories)
    _, edition = make_edition(tmp_path, FakeGemini(), NOW)
    top = [s["id"] for s in edition["top"]]
    more = [s["id"] for group in edition["sections"].values() for s in group]
    assert len(top) == 5 and "dev" in top, "at most four AI stories"
    assert len(more) == 3 and not set(top) & set(more)

    tomorrow = NOW + timedelta(hours=24)
    late = story("new", section="ai", explanation=explanation())
    late.first_seen = tomorrow - timedelta(hours=1)
    store.save(tmp_path, [late])
    _, edition = make_edition(tmp_path, FakeGemini(), tomorrow)
    assert [s["id"] for s in edition["top"]] == ["new"], "yesterday's stories are not repeated"


def test_full_edition_stays_but_takes_corrections(tmp_path):
    sections = ["ai"] * 4 + ["inventions"] * 3 + ["developer"] * 3
    stories = [story(f"s{i}", section=s, explanation=explanation()) for i, s in enumerate(sections)]
    store.save(tmp_path, stories)
    make_edition(tmp_path, FakeGemini(), NOW)

    stories[0].explanation["headline"] = "Corrected"
    slow = story("slow", section="security", explanation=explanation())
    later = story("later", section="security", importance=10, explanation=explanation())
    later.first_seen = NOW + timedelta(hours=1)
    store.save(tmp_path, [*stories, slow, later])
    _, edition = make_edition(tmp_path, FakeGemini(), NOW + timedelta(hours=2))
    assert "Corrected" in [s["explanation"]["headline"] for s in edition["top"]]
    more = [s["id"] for s in edition["sections"]["security"]]
    assert more == ["slow"], "explained late, but from this window. Later news waits."


def test_quiet_day_still_builds(tmp_path):
    result, edition = make_edition(tmp_path, FakeGemini(), NOW)
    assert result == {"top": 0, "problems": []}
    assert edition["top"] == edition["links_only"] == []


def test_window_continues_from_the_last_edition():
    last = {"window_end": (NOW - timedelta(hours=26)).isoformat()}
    assert window_start([last], NOW) == NOW - timedelta(hours=26)
    assert window_start([], NOW) == NOW - timedelta(hours=24)


def test_edition_waits_for_eight_in_india():
    assert not is_due(datetime(2026, 12, 24, 2, 29, tzinfo=UTC))
    assert is_due(datetime(2026, 12, 24, 2, 30, tzinfo=UTC))


# --- the website's files -------------------------------------------------------


def test_publish_trims_old_days_but_keeps_explained_stories(tmp_path):
    old = [story("kept", section="ai", explanation=explanation()), story("dropped", section="ai")]
    for s in old:
        s.first_seen = NOW - timedelta(days=9)
    store.save(tmp_path, old)
    store.save(tmp_path, [story("new", section="ai"), story("noise", section="other")])
    publish(tmp_path, {"ok": True}, NOW)

    def ids(name):
        return [s["id"] for s in json.loads((tmp_path / name).read_text())]

    assert ids("live.json") == ["new"]
    assert ids("search.json") == ["kept"]
    assert ids("stories/2026-12-15.json") == ["kept"]


def test_projects_remember_their_latest_day(tmp_path):
    (tmp_path / "editions").mkdir()
    for day, stars in (("2026-12-23", 10), ("2026-12-24", 20)):
        edition = {"date": day, "projects": [{"name": "a/b", "stars": stars}]}
        (tmp_path / "editions" / f"{day}.json").write_text(json.dumps(edition))
    publish(tmp_path, {"ok": True}, NOW)

    def read(name):
        return json.loads((tmp_path / name).read_text())

    assert read("chosen-projects.json") == [{"name": "a/b", "stars": 20, "day": "2026-12-24"}]
    assert read("index.json")["editions"] == ["2026-12-24", "2026-12-23"]
