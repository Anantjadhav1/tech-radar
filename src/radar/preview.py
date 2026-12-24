"""Turns an edition into a readable Markdown page, until the website exists."""

from datetime import datetime

from .store import IST

SUPPORT = {
    "official": "Official announcement",
    "multiple": "Reported by several outlets",
    "single": "Single source",
}
SECTION_NAMES = {
    "ai": "AI and machine learning",
    "inventions": "New technology and inventions",
    "developer": "Developer updates",
    "security": "Cybersecurity",
    "business": "Startups and industry",
}


def when(story: dict) -> str:
    word = "Published" if story["date_kind"] == "published" else "Shared"
    moment = datetime.fromisoformat(story["date"]).astimezone(IST)
    event = story["explanation"]["event_date"]
    return f"{word} {moment:%d %b %Y}" + (f", happened {event}" if event else "")


def story_lines(story: dict, full: bool) -> list[str]:
    e = story["explanation"]
    sources = ", ".join(f"[{a['source_name']}]({a['url']})" for a in story["articles"])
    checked = "facts checked" if story["checked_by"] else "not checked yet"
    lines = [f"### {e['headline']}", ""]
    lines += [f"*{SUPPORT[story['support']]} · {when(story)} · {checked}*", ""]
    lines += [e["what_happened"], ""]
    parts = [("Why it matters", "why_it_matters"), ("How it works", "how_it_works")]
    if full:
        parts += [("Real use", "real_use"), ("Impact on the industry", "industry_impact")]
    parts += [("Try it", "for_developers")]
    for label, name in parts:
        if e[name]:
            lines += [f"**{label}:** {e[name]}", ""]
    if e["subject_link"]:
        lines += [f"**Connects to {e['subject']}:** {e['subject_link']}", ""]
    lines += [f"Sources: {sources}", ""]
    if e["resources"]:
        lines += ["Code and papers: " + ", ".join(f"<{r}>" for r in e["resources"]), ""]
    return lines


def to_markdown(edition: dict) -> str:
    lines = [f"# Tech Radar, {datetime.fromisoformat(edition['date']):%d %B %Y}", ""]
    lines += ["## Top stories", ""]
    for number, story in enumerate(edition["top"]):
        lines += story_lines(story, full=number < 3)
    if not edition["top"]:
        lines += ["No significant update.", ""]
    for name, stories in edition["sections"].items():
        lines += [f"## {SECTION_NAMES[name]}", ""]
        for story in stories:
            lines += story_lines(story, full=False)
        if not stories:
            lines += ["No further significant update.", ""]
    if edition["links_only"]:
        lines += ["## Also in the news", ""]
        lines += [f"- [{i['headline']}]({i['url']}), {i['source']}" for i in edition["links_only"]]
        lines += [""]
    if edition["projects"]:
        lines += ["## Open-source projects", ""]
        for p in edition["projects"]:
            lines += [f"### [{p['name']}]({p['url']})", ""]
            lines += [f"*{p['stars']:,} stars · {p['stack']}*", "", p["what_it_does"], ""]
            lines += [f"**Why it is interesting:** {p['why_interesting']}", ""]
            lines += [f"**Try it:** {p['how_to_try']}", ""]
    learning = edition["learning"]
    if learning:
        topic = learning["topic"]
        lines += [f"## Learn today: {topic['name']}", "", learning["why_learn"], ""]
        lines += [f"**Know first:** {learning['prerequisites']}", ""]
        lines += [f"**Task:** {learning['task']}", ""]
        lines += [f"**Time:** about {learning['minutes']} minutes", ""]
        lines += [f"**Resource:** <{topic['url']}>", "", "## Quick revision", ""]
        lines += [f"- {fact}" for fact in learning["facts"]] + [""]
        lines += [f"- **{t['term']}:** {t['meaning']}" for t in learning["terms"]] + [""]
        lines += [f"**Answer this yourself:** {learning['question']}", ""]
        lines += [f"**Trend to watch:** {learning['trend']}", "", learning["closing_line"], ""]
    return "\n".join(lines)
