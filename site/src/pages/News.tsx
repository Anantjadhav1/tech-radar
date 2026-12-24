import { useEffect, useRef, useState } from "react";
import { headline, useData, useEdition, type Edition, type Index, type Section, type Story } from "../data";
import { indianDate, longDay, SECTION_IDS, SECTIONS, shortDate, time } from "../format";
import { useProgress } from "../progress";
import { Notice, Out, PageHead, StoryView, Tabs } from "../ui";

const LAST_VISIT = "tech-radar-last-visit";
const FILTER = "tech-radar-sections";
const PAGE = 30;

const TABS: Record<string, string> = {
  top: "Top stories",
  ...Object.fromEntries(SECTION_IDS.map((id) => [id, SECTIONS[id].short])),
  latest: "Latest",
};

/** Go to a story, open it, and move the keyboard there. */
function show(id: string) {
  const story = document.getElementById(`story-${id}`);
  story?.scrollIntoView({ block: "start" });
  const button = story?.querySelector<HTMLButtonElement>("[aria-expanded]");
  button?.focus({ preventScroll: true });
  if (button?.getAttribute("aria-expanded") === "false") button.click();
}

export function News({ index, tab = "top", open }: { index: Index; tab?: string; open?: string }) {
  const active = tab in TABS ? tab : "top";
  return (
    <>
      <PageHead tone="news" title="News">
        <p>Everything here comes from the last two days, and every story links to its source.</p>
      </PageHead>
      <Tabs label="News sections" base="news" tabs={TABS} active={active} />
      {active === "top" && <Top index={index} open={open} />}
      {active === "latest" && <Latest version={index.updated} />}
      {active !== "top" && active !== "latest" && (
        <SectionNews key={active} index={index} section={active as Section} />
      )}
    </>
  );
}

function Top({ index, open }: { index: Index; open?: string }) {
  const { data: edition, failed } = useEdition(index);
  const progress = useProgress();
  const ready = edition !== null;
  useEffect(() => {
    if (ready && open) show(open);
  }, [ready, open]);

  if (index.editions.length === 0) {
    return <p className="sheet">The first edition is being prepared. The Latest page already has news.</p>;
  }
  if (!edition) return <Notice failed={failed} />;
  const read = edition.top.filter((s) => s.id in progress.read).length;
  return (
    <>
      <div className="intro">
        <h2>Top stories, {longDay(edition.date)}</h2>
        <p>
          Chosen from everything published between {time(edition.window_start)} on{" "}
          {shortDate(edition.window_start)} and {time(edition.window_end)} on{" "}
          {shortDate(edition.window_end)}.{" "}
          {read > 0 && `You have read ${read} of ${edition.top.length}.`}
        </p>
      </div>
      <TopStories edition={edition} />
    </>
  );
}

export function TopStories({ edition }: { edition: Edition }) {
  return (
    <>
      <div className="sheet" id="top">
        {edition.top.map((story, i) => (
          <StoryView key={story.id} story={story} number={i + 1} />
        ))}
        {edition.top.length === 0 && <p>There was no significant news in this period.</p>}
      </div>
      {edition.links_only.length > 0 && (
        <div className="sheet">
          <h2>Also in the news</h2>
          <p>Our reader could not open these articles, so there is only a link.</p>
          <ul>
            {edition.links_only.map((link) => (
              <li key={link.url}>
                <Out href={link.url}>{link.headline}</Out>, {link.source}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function SectionNews({ index, section }: { index: Index; section: Section }) {
  const { data: edition, failed } = useEdition(index);
  const { data: live } = useData<Story[]>("live.json", index.updated);
  const [shown, setShown] = useState(PAGE);
  if (!edition && index.editions.length > 0) return <Notice failed={failed} />;

  const chosen = edition
    ? [...edition.top.filter((s) => s.section === section), ...edition.sections[section]]
    : [];
  const others = (live ?? []).filter(
    (s) => s.section === section && !chosen.some((c) => c.id === s.id),
  );
  return (
    <>
      <div className={`intro ${section}`}>
        <h2 className="section-title">{SECTIONS[section].name}</h2>
      </div>
      <div className="sheet one-section" id="chosen">
        {chosen.map((story) => (
          <StoryView key={story.id} story={story} />
        ))}
        {chosen.length === 0 && <p>No significant update today.</p>}
      </div>
      {others.length > 0 && (
        <div className="sheet one-section" id="others">
          <h2>More from the last two days</h2>
          {others.slice(0, shown).map((story) => (
            <StoryView key={story.id} story={story} />
          ))}
          {others.length > shown && (
            <div className="actions">
              <button onClick={() => setShown(shown + PAGE)}>Show older stories</button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function readFilter(): Section[] {
  const saved = (localStorage.getItem(FILTER) ?? "").split(",");
  return SECTION_IDS.filter((s) => saved.includes(s));
}

function Latest({ version }: { version: string }) {
  const { data, failed } = useData<Story[]>("live.json", version);
  const [chosen, setChosen] = useState<Section[]>(readFilter);
  const [words, setWords] = useState("");
  const [shown, setShown] = useState(PAGE);
  // Stories that arrived after your last visit are marked as new.
  const lastVisit = useRef(localStorage.getItem(LAST_VISIT) ?? "");
  useEffect(() => {
    localStorage.setItem(LAST_VISIT, new Date().toISOString());
  }, [version]);

  if (!data) return <Notice failed={failed} />;

  const toggle = (section: Section) => {
    const next = chosen.includes(section) ? chosen.filter((s) => s !== section) : [...chosen, section];
    setChosen(next);
    localStorage.setItem(FILTER, next.join(","));
  };
  const wanted = words.trim().toLowerCase();
  const stories = data.filter(
    (s) =>
      (chosen.length === 0 || chosen.includes(s.section)) &&
      `${headline(s)} ${s.headline}`.toLowerCase().includes(wanted),
  );
  // Stories found by the same run share the same moment.
  const groups = new Map<string, Story[]>();
  for (const s of stories.slice(0, shown)) {
    groups.set(s.first_seen, [...(groups.get(s.first_seen) ?? []), s]);
  }
  const isFresh = (s: Story) => lastVisit.current !== "" && s.first_seen > lastVisit.current;
  const freshCount = data.filter(isFresh).length;

  return (
    <>
      <div className="intro">
        <h2>Latest, newest first</h2>
        <p>
          This page updates by itself about every two hours
          {freshCount > 0 && `, and ${freshCount} stories arrived since your last visit`}.
        </p>
        <div className="filters">
          <label htmlFor="live-search">Search</label>
          <input
            id="live-search"
            type="search"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
          <div role="group" aria-label="Show only these sections">
            {SECTION_IDS.map((section) => (
              <button
                key={section}
                className={section}
                aria-pressed={chosen.includes(section)}
                onClick={() => toggle(section)}
              >
                {SECTIONS[section].short}
              </button>
            ))}
          </div>
        </div>
      </div>
      {[...groups].map(([moment, group]) => (
        <div key={moment} className="sheet">
          <h2>
            Found at {time(moment)}, {longDay(indianDate(new Date(moment)))}
          </h2>
          {group.map((story) => (
            <StoryView key={story.id} story={story} fresh={isFresh(story)} />
          ))}
        </div>
      ))}
      {stories.length > shown && (
        <div className="actions">
          <button onClick={() => setShown(shown + PAGE)}>Show older stories</button>
        </div>
      )}
      {stories.length === 0 && <p className="sheet">No story matches. Try fewer words or sections.</p>}
    </>
  );
}
