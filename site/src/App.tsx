import { useEffect, useRef, useState } from "react";
import { useIndex } from "./data";
import { ago } from "./format";
import { Archive, StoryPage } from "./pages/Archive";
import { Learn } from "./pages/Learn";
import { Live } from "./pages/Live";
import { Status } from "./pages/Status";
import { Today } from "./pages/Today";
import { Notice } from "./ui";

const PAGES = { today: "Today", live: "Live", learn: "Learn", archive: "Archive", status: "Status" };

/** The part after # in the address chooses the page: #/archive/2026-12-24 */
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
  return <span className="updated">Updated {ago(moment)}</span>;
}

export function App() {
  const [page = "", first, second] = useRoute();
  const index = useIndex();
  const main = useRef<HTMLElement>(null);
  const active = page === "story" ? "archive" : page in PAGES ? page : "today";

  useEffect(() => {
    document.title =
      active === "today" ? "Tech Radar" : `${PAGES[active as keyof typeof PAGES]}, Tech Radar`;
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
        Skip to the news
      </a>
      <header>
        <a className="brand" href="#/today">
          <img src="./icon.svg" alt="" width="28" height="28" />
          Tech Radar
        </a>
        <nav aria-label="Pages">
          {Object.entries(PAGES).map(([id, name]) => (
            <a key={id} href={`#/${id}`} aria-current={id === active ? "page" : undefined}>
              {name}
            </a>
          ))}
        </nav>
        {index.data && <Updated moment={index.data.updated} />}
      </header>
      <main ref={main} tabIndex={-1}>
        {index.data ? (
          <>
            {active === "today" && <Today index={index.data} day={index.data.editions[0]} />}
            {active === "live" && <Live version={index.data.updated} />}
            {active === "learn" && <Learn index={index.data} />}
            {active === "status" && <Status index={index.data} />}
            {page === "story" && (
              <StoryPage day={first} id={second} version={index.data.updated} />
            )}
            {page === "archive" &&
              (first ? <Today index={index.data} day={first} past /> : <Archive index={index.data} />)}
          </>
        ) : (
          <Notice failed={index.failed} />
        )}
      </main>
      <footer>
        <p>
          Explanations are written by AI from the linked articles, then compared with them by a second
          AI. Mistakes are still possible, so open the source before you rely on a fact.
        </p>
        <p>
          <a href="https://github.com/Anantjadhav1/tech-radar">How it works, and all the code</a>
        </p>
      </footer>
    </>
  );
}
