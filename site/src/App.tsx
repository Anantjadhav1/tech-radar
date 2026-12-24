import { Bookmark, Search as SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useIndex, type Index, type Section } from "./data";
import { ago, SECTION_IDS, SECTIONS } from "./format";
import { Day, Days } from "./pages/Days";
import { Latest } from "./pages/Latest";
import { Projects } from "./pages/Projects";
import { Saved, Search, StoryPage } from "./pages/Search";
import { SectionPage } from "./pages/SectionPage";
import { Status } from "./pages/Status";
import { Today } from "./pages/Today";
import { Notice } from "./ui";

const TABS: Record<string, string> = {
  today: "Today",
  ...Object.fromEntries(SECTION_IDS.map((id) => [id, SECTIONS[id].short])),
  projects: "Projects",
  latest: "Latest",
};

/** Addresses from earlier versions of the website, which friends may have saved. */
function modern([page, first, second]: string[]): string[] {
  if (page === "news") {
    if (!first || first === "top") return ["today", second];
    return [first, second];
  }
  if (page === "live") return ["latest"];
  if (page === "edition" || (page === "archive" && first)) return ["day", first];
  if (page === "library" || page === "archive") return first === "saved" ? ["saved"] : ["search"];
  return [page, first, second];
}

/** The part after # in the address chooses the page: #/ai */
function useRoute(): string[] {
  const read = () => modern(location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent));
  const [route, setRoute] = useState(read);
  const page = useRef("");
  useEffect(() => {
    const change = () => setRoute(read());
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    // Opening a story on top of a page must not move the page.
    const now = route[0] === "day" ? `day ${route[1]}` : route[0];
    if (page.current && page.current !== now) scrollTo({ top: 0, behavior: "instant" });
    page.current = now;
  }, [route]);
  return route;
}

function Updated({ moment }: { moment: string }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => redraw((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);
  return <a href="#/status">Updated {ago(moment)}</a>;
}

function Content({ route: [page, first, second], index }: { route: string[]; index: Index }) {
  if (SECTION_IDS.includes(page as Section)) {
    return <SectionPage key={page} index={index} section={page as Section} open={first} />;
  }
  switch (page) {
    case "projects":
      return <Projects index={index} open={first} />;
    case "latest":
      return <Latest version={index.updated} open={first} />;
    case "search":
      return <Search version={index.updated} />;
    case "saved":
      return <Saved />;
    case "day":
      return first ? <Day index={index} day={first} open={second} /> : <Days index={index} />;
    case "story":
      return <StoryPage day={first} id={second} version={index.updated} />;
    case "status":
      return <Status index={index} />;
    default:
      return <Today index={index} open={first} />;
  }
}

const OTHER_PAGES = ["search", "saved", "day", "story", "status"];

export function App() {
  const route = useRoute();
  const index = useIndex();
  const main = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLElement>(null);
  const page = route[0];
  const active = page in TABS || OTHER_PAGES.includes(page) ? page : "today";

  useEffect(() => {
    document.title = active === "today" || !(active in TABS) ? "Tech Radar" : `${TABS[active]}, Tech Radar`;
    // On a phone the tabs are wider than the screen, so bring the open one into view.
    const row = tabs.current;
    const tab = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && tab) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.clientWidth) / 2;
  }, [active]);

  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Skip the menu
      </a>
      <header className="top">
        <a className="brand" href="#/today">
          <img src="./icon.svg" alt="" width="32" height="32" />
          Tech Radar
        </a>
        <nav aria-label="Topics" ref={tabs}>
          {Object.entries(TABS).map(([id, name]) => (
            <a key={id} href={`#/${id}`} className={id} aria-current={id === active ? "page" : undefined}>
              {name}
            </a>
          ))}
        </nav>
        <div className="tools">
          <a href="#/search" aria-label="Search" aria-current={active === "search" ? "page" : undefined}>
            <SearchIcon aria-hidden size={22} />
          </a>
          <a href="#/saved" aria-label="Saved stories" aria-current={active === "saved" ? "page" : undefined}>
            <Bookmark aria-hidden size={22} />
          </a>
        </div>
      </header>
      <main ref={main} tabIndex={-1}>
        {index.data ? <Content route={route} index={index.data} /> : <Notice failed={index.failed} />}
      </main>
      <footer>
        <p>
          The summaries are written by AI from the linked articles. Mistakes are possible, so open the
          source before you rely on a fact.
        </p>
        <nav aria-label="More pages">
          {index.data && <Updated moment={index.data.updated} />}
          <a href="#/day">Older days</a>
          <a href="https://github.com/Anantjadhav1/tech-radar">How it works</a>
        </nav>
      </footer>
    </>
  );
}
