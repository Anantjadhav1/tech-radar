"""The shapes of the data that move through the program."""

from dataclasses import asdict, dataclass, field
from datetime import datetime

# What an article's date really tells us. Hacker News and Hugging Face only
# know when a link was posted there, which can be long after it was published.
PUBLISHED = "published"
LISTED = "listed"

SAVED_AI_FIELDS = (
    "section", "importance", "relevance", "explanation", "basis", "checked_by", "corrections",
)


@dataclass(frozen=True)
class Source:
    id: str
    name: str
    kind: str
    trust: str
    url: str
    active: bool = True


@dataclass
class Article:
    source_id: str
    source_name: str
    trust: str
    title: str
    url: str
    date: datetime
    date_kind: str = PUBLISHED
    summary: str = ""
    popularity: int = 0

    def to_dict(self) -> dict:
        return {**asdict(self), "date": self.date.isoformat()}

    @classmethod
    def from_dict(cls, raw: dict) -> "Article":
        return cls(**{**raw, "date": datetime.fromisoformat(raw["date"])})


@dataclass
class Story:
    id: str
    first_seen: datetime
    articles: list[Article] = field(default_factory=list)
    # Filled in by the AI. An empty section means "not sorted yet".
    section: str = ""
    importance: int = 0
    relevance: int = 0
    explanation: dict = field(default_factory=dict)
    # What the explanation was written from: "article", "summary" or "none".
    basis: str = ""
    checked_by: str = ""
    corrections: int = 0

    @property
    def lead(self) -> Article:
        """The article to show first: official, then media, then earliest."""
        order = {"official": 0, "media": 1, "signal": 2}
        return min(self.articles, key=lambda a: (order[a.trust], a.date))

    @property
    def support(self) -> str:
        """How well the story is backed up, shown to the reader."""
        if any(a.trust == "official" for a in self.articles):
            return "official"
        outlets = {a.source_id for a in self.articles if a.trust == "media"}
        return "multiple" if len(outlets) > 1 else "single"

    @property
    def popularity(self) -> int:
        return max(a.popularity for a in self.articles)

    @property
    def score(self) -> float:
        """Used to choose stories: mostly importance, then usefulness to a student."""
        backed_up = 0.5 if self.support != "single" else 0
        return round(0.6 * self.importance + 0.4 * self.relevance + backed_up, 1)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "first_seen": self.first_seen.isoformat(),
            "headline": self.lead.title,
            "url": self.lead.url,
            "date": self.lead.date.isoformat(),
            "date_kind": self.lead.date_kind,
            "support": self.support,
            "popularity": self.popularity,
            "section": self.section,
            "importance": self.importance,
            "relevance": self.relevance,
            "score": self.score,
            "explanation": self.explanation,
            "basis": self.basis,
            "checked_by": self.checked_by,
            "corrections": self.corrections,
            "articles": [a.to_dict() for a in self.articles],
        }

    @classmethod
    def from_dict(cls, raw: dict) -> "Story":
        return cls(
            id=raw["id"],
            first_seen=datetime.fromisoformat(raw["first_seen"]),
            articles=[Article.from_dict(a) for a in raw["articles"]],
            **{name: raw[name] for name in SAVED_AI_FIELDS},
        )
