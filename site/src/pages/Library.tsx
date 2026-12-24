import { useState } from "react";
import { useData, type Index, type SearchLine, type Story } from "../data";
import { longDay, plainDay } from "../format";
import { useProgress } from "../progress";
import { Notice, PageHead, SectionName, StoryView, Tabs } from "../ui";

const TABS = { search: "Search", saved: "Saved stories", editions: "Old editions" };
const MOST_RESULTS = 60;

export function Library({ index, tab = "search" }: { index: Index; tab?: string }) {
  const active = tab in TABS ? tab : "search";
  return (
    <>
      <PageHead tone="library" title="Library">
        <p>Everything from earlier days, and the stories you saved.</p>
      </PageHead>
      <Tabs label="Library pages" base="library" tabs={TABS} active={active} />
      {active === "search" && <Search version={index.updated} />}
      {active === "saved" && <Saved />}
      {active === "editions" && (
        <div className="sheet">
          <h2>Old editions</h2>
          <ul className="lines">
            {index.editions.map((day) => (
              <li key={day}>
                <a href={`#/edition/${day}`}>{longDay(day)}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Search({ version }: { version: string }) {
  const { data, failed } = useData<SearchLine[]>("search.json", version);
  const [words, setWords] = useState("");
  if (!data) return <Notice failed={failed} />;
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  const results = data.filter((line) => {
    const text = `${line.headline} ${line.organisation}`.toLowerCase();
    return wanted.every((word) => text.includes(word));
  });
  return (
    <div className="sheet">
      <div className="filters">
        <label htmlFor="library-search">Search all explained stories</label>
        <input
          id="library-search"
          type="search"
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
      </div>
      <p role="status">
        {results.length === 1 ? "1 story" : `${results.length} stories`}
        {results.length > MOST_RESULTS && `, showing the newest ${MOST_RESULTS}`}
      </p>
      <ul className="lines">
        {results.slice(0, MOST_RESULTS).map((line) => (
          <li key={`${line.day}-${line.id}`}>
            <a href={`#/story/${line.day}/${line.id}`}>{line.headline}</a>
            <span className="meta">
              <SectionName section={line.section} />
              <span>{plainDay(line.day)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Saved() {
  const saved = Object.entries(useProgress().saved).reverse();
  return (
    <div className="sheet">
      <h2>Your saved stories</h2>
      {saved.length === 0 && <p>Press Save on a story and it will wait for you here.</p>}
      <ul className="lines">
        {saved.map(([id, story]) => (
          <li key={id}>
            <a href={`#/story/${story.day}/${id}`}>{story.headline}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StoryPage({ day, id, version }: { day?: string; id?: string; version: string }) {
  const { data, failed } = useData<Story[]>(day ? `stories/${day}.json` : null, version);
  if (!data) return <Notice failed={failed} />;
  const story = data.find((s) => s.id === id);
  return (
    <>
      <PageHead tone="library" title="One story" />
      <div className="sheet">
        {story ? <StoryView story={story} startOpen /> : <p>This story is no longer kept.</p>}
      </div>
      <p>
        <a href="#/news">See today's news</a>
      </p>
    </>
  );
}
