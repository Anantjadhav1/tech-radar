"""Reads the text of one article so the AI can explain it from the source.

The text is used once and thrown away. Only our own explanation is saved.
"""

import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import httpx
import trafilatura

TEXT_LIMIT = 7000
ENOUGH_TEXT = 250
RESOURCE = re.compile(
    r"https://(?:github\.com/[\w.-]+/[\w.-]+|huggingface\.co/(?!blog|papers|docs|join|spaces$)[\w.-]+/[\w.-]+"
    r"|arxiv\.org/abs/[\w.]+)"
)


@dataclass
class Page:
    text: str = ""
    links: list[str] = field(default_factory=list)


class PageReader:
    def __init__(self, client: httpx.Client):
        self.client = client
        self.rules: dict[str, RobotFileParser | None] = {}

    def allowed(self, url: str) -> bool:
        """Follow robots.txt, where a website says what programs may read."""
        parts = urlsplit(url)
        site = f"{parts.scheme}://{parts.netloc}"
        if site not in self.rules:
            rules = RobotFileParser()
            try:
                reply = self.client.get(f"{site}/robots.txt")
                if reply.status_code >= 500:
                    rules = None
                else:
                    # A missing file means there are no restrictions.
                    lines = reply.text.splitlines() if reply.status_code == 200 else []
                    rules.parse(lines)
            except httpx.HTTPError:
                rules = None
            self.rules[site] = rules
        rules = self.rules[site]
        return rules is not None and rules.can_fetch("tech-radar", url)

    def read(self, url: str) -> Page:
        """An empty Page means the article could not be read. That is not an error."""
        try:
            if not self.allowed(url):
                return Page()
            reply = self.client.get(url)
        except httpx.HTTPError:
            return Page()
        if reply.status_code != 200 or "html" not in reply.headers.get("content-type", ""):
            return Page()
        text = trafilatura.extract(reply.text, include_comments=False) or ""
        links = dict.fromkeys(link.removesuffix(".git") for link in RESOURCE.findall(reply.text))
        return Page(text=text[:TEXT_LIMIT], links=list(links)[:12])
