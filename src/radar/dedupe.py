"""Groups articles about the same event into one story."""

import hashlib
import re
from collections import Counter
from datetime import datetime
from urllib.parse import parse_qsl, urlencode, urlsplit

from .models import Article, Story

SIMILAR_ENOUGH = 0.5
RARE_WORDS_NEEDED = 3
TRACKING = re.compile(r"^(utm_.*|fbclid|gclid|ref|ref_src|cmpid|guccounter)$")
SMALL_WORDS = set(
    "a an and are as at be by for from has have how in into is it its new now of on"
    " or our says that the their this to up what when why will with you your"
    " rs inr usd cr crore lakh mn bn million billion fy".split()
)


def canonical_url(url: str) -> str:
    """The same page written the same way, whatever link led to it."""
    parts = urlsplit(url)
    host = (parts.hostname or "").removeprefix("www.")
    query = urlencode([p for p in parse_qsl(parts.query) if not TRACKING.match(p[0])])
    return f"{host}{parts.path.rstrip('/')}" + (f"?{query}" if query else "")


def title_words(title: str) -> set[str]:
    text = re.sub(r"['’]s\b", "", title.lower())
    # Numbers and letters are split, so "$27M" and "27 Mn" share the word "27".
    words = re.findall(r"\d+(?:\.\d+)*|[^\W\d_]+", text)
    # Dropping a final "s" lets "launches" and "launch", "chips" and "chip" meet.
    words = {re.sub(r"(?<=[a-z]{3})(es|s)$", "", w) for w in words}
    return {w for w in words if len(w) > 1 or w.isdigit()} - SMALL_WORDS


def rare_words(titles: list[str]) -> set[str]:
    """Words few of today's titles use, such as company names and amounts."""
    counts = Counter(w for title in titles for w in title_words(title))
    limit = max(4, len(titles) // 50)
    return {w for w, count in counts.items() if count <= limit}


def similarity(a: str, b: str, rare: set[str] = frozenset()) -> float:
    """Shared words divided by all words: 0 is unrelated, 1 is identical.

    Two outlets often word the same news differently, so sharing several rare
    words is also enough.
    """
    first, second = title_words(a), title_words(b)
    numbers_a = {w for w in first if w[0].isdigit()}
    numbers_b = {w for w in second if w[0].isdigit()}
    # "Python 3.14" and "Python 3.15" look alike but are different news.
    if numbers_a and numbers_b and not numbers_a & numbers_b:
        return 0.0
    if min(len(first), len(second)) < 3:
        return float(first == second and bool(first))
    score = len(first & second) / len(first | second)
    if len(first & second & rare) >= RARE_WORDS_NEEDED:
        return max(score, SIMILAR_ENOUGH)
    return score


def find_story(
    article: Article, stories: list[Story], rare: set[str]
) -> Story | None:
    address = canonical_url(article.url)
    for story in stories:
        if any(canonical_url(a.url) == address for a in story.articles):
            return story
    best, best_score = None, SIMILAR_ENOUGH
    for story in stories:
        for other in story.articles:
            # One outlet rarely reports the same event twice under similar titles;
            # repeated wording there is usually a series ("Weekly update ...").
            if other.source_id == article.source_id:
                continue
            score = similarity(article.title, other.title, rare)
            if score >= best_score:
                best, best_score = story, score
    return best


def merge(articles: list[Article], stories: list[Story], now: datetime) -> int:
    """Add articles to existing stories or start new ones. Returns how many started."""
    started = 0
    known = [a for story in stories for a in story.articles]
    rare = rare_words(list({a.url: a.title for a in known + articles}.values()))
    for article in sorted(articles, key=lambda a: a.date):
        story = find_story(article, stories, rare)
        if story is None:
            digest = hashlib.sha256(canonical_url(article.url).encode()).hexdigest()
            stories.append(Story(id=digest[:12], first_seen=now, articles=[article]))
            started += 1
            continue
        address = canonical_url(article.url)
        for old in story.articles:
            if old.source_id == article.source_id and canonical_url(old.url) == address:
                old.popularity = max(old.popularity, article.popularity)
                break
        else:
            story.articles.append(article)
    return started
