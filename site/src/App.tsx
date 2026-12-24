import {
  Activity,
  FolderGit2,
  GraduationCap,
  House,
  Library as LibraryIcon,
  MessagesSquare,
  Newspaper,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useIndex, type Index } from "./data";
import { ago } from "./format";
import { EditionPage } from "./pages/EditionPage";
import { Home } from "./pages/Home";
import { Interview } from "./pages/Interview";
import { Learn } from "./pages/Learn";
import { Library, StoryPage } from "./pages/Library";
import { News } from "./pages/News";
import { Projects } from "./pages/Projects";
import { Status } from "./pages/Status";
import { Notice } from "./ui";

const PAGES = {
  home: { name: "Home", icon: House },
  news: { name: "News", icon: Newspaper },
  learn: { name: "Learn", icon: GraduationCap },
  interview: { name: "Interview", icon: MessagesSquare },
  projects: { name: "Projects", icon: FolderGit2 },
  library: { name: "Library", icon: LibraryIcon },
  status: { name: "Status", icon: Activity },
};
type Page = keyof typeof PAGES;

// Pages that belong to the library but have no link of their own in the menu, and
// addresses from the first version of the website, which friends may have saved.
const BELONGS_TO: Record<string, Page> = {
  story: "library",
  edition: "library",
  archive: "library",
  today: "home",
  live: "news",
};

/** The part after # in the address chooses the page: #/news/ai */
function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const change = () => {
      setRoute(read());
      scrollTo(0, 0);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  return route;
}

function Updated({ moment }: { moment: string }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => redraw((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <a className="updated" href="#/status">
      Updated {ago(moment)}
    </a>
  );
}

function Content({ route, index }: { route: string[]; index: Index }) {
  const [page, first, second] = route;
  switch (page) {
    case "news":
      return <News index={index} tab={first} open={second} />;
    case "live":
      return <News index={index} tab="latest" />;
    case "learn":
      return <Learn index={index} tab={first} />;
    case "interview":
      return <Interview index={index} tab={first} />;
    case "projects":
      return <Projects index={index} />;
    case "library":
      return <Library index={index} tab={first} />;
    case "archive":
    case "edition":
      return first ? <EditionPage index={index} day={first} tab={second} /> : <Library index={index} />;
    case "story":
      return <StoryPage day={first} id={second} version={index.updated} />;
    case "status":
      return <Status index={index} />;
    default:
      return <Home index={index} />;
  }
}

export function App() {
  const route = useRoute();
  const index = useIndex();
  const main = useRef<HTMLElement>(null);
  const page = route[0];
  const active: Page = page in PAGES ? (page as Page) : (BELONGS_TO[page] ?? "home");

  useEffect(() => {
    document.title = active === "home" ? "Tech Radar" : `${PAGES[active].name}, Tech Radar`;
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
      <header>
        <a className="brand" href="#/home">
          <img src="./icon.svg" alt="" width="30" height="30" />
          Tech Radar
        </a>
        <nav aria-label="Main menu">
          {Object.entries(PAGES).map(([id, { name, icon: Icon }]) => (
            <a
              key={id}
              href={`#/${id}`}
              className={`tone-${id}`}
              aria-current={id === active ? "page" : undefined}
            >
              <Icon aria-hidden size={22} />
              {name}
            </a>
          ))}
        </nav>
        {index.data && <Updated moment={index.data.updated} />}
        <a className="library-link" href="#/library" aria-label="Library">
          <LibraryIcon aria-hidden size={22} />
        </a>
      </header>
      <div className="page">
        <main ref={main} tabIndex={-1}>
          {index.data ? <Content route={route} index={index.data} /> : <Notice failed={index.failed} />}
        </main>
        <footer>
          <p>
            Explanations are written by AI from the linked articles, then compared with them by a
            second AI. Mistakes are still possible, so open the source before you rely on a fact.
          </p>
          <p>
            <a href="https://github.com/Anantjadhav1/tech-radar">How it works, and all the code</a>
          </p>
        </footer>
      </div>
    </>
  );
}
