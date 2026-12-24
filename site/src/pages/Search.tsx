import { useState } from "react";
import { useData, type SearchLine, type Section, type Story } from "../data";
import { plainDay, SECTIONS } from "../format";
import { useProgress } from "../progress";
import { BackLink, Notice, StoryText, Title } from "../ui";

const MOST_RESULTS = 60;

function Line({ id, day, headline, section }: Omit<SearchLine, "organisation">) {
  return (
    <li>
      <a href={`#/story/${day}/${id}`}>{headline}</a>
      <span className={`line-note ${section}`}>
        {SECTIONS[section] && <span className="tag">{SECTIONS[section].short}</span>}
        {plainDay(day)}
      </span>
    </li>
  );
}

export function Search({ version }: { version: string }) {
  const { data, failed } = useData<SearchLine[]>("search.json", version);
  const [words, setWords] = useState("");
  if (!data) return <Notice failed={failed} />;
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  const results = data.filter((line) => {
    const text = `${line.headline} ${line.organisation}`.toLowerCase();
    return wanted.every((word) => text.includes(word));
  });
  return (
    <>
      <Title tone="latest">Search</Title>
      <label className="search-label" htmlFor="search">
        A word from the heading, or a company
      </label>
      <input
        id="search"
        type="search"
        value={words}
        onChange={(event) => setWords(event.target.value)}
      />
      <p role="status">
        {results.length === 1 ? "1 story" : `${results.length} stories`}
        {results.length > MOST_RESULTS && `, showing the newest ${MOST_RESULTS}`}
      </p>
      <ul className="lines">
        {results.slice(0, MOST_RESULTS).map((line) => (
          <Line key={`${line.day}-${line.id}`} {...line} />
        ))}
      </ul>
    </>
  );
}

export function Saved() {
  const saved = Object.entries(useProgress().saved).reverse();
  return (
    <>
      <Title tone="latest">Saved stories</Title>
      {saved.length === 0 && <p>Open a story and press Save. It will wait for you here.</p>}
      <ul className="lines">
        {saved.map(([id, s]) => (
          <Line key={id} id={id} day={s.day} headline={s.headline} section={s.section as Section} />
        ))}
      </ul>
    </>
  );
}

/** One story on its own page, for shared links, search and saved stories. */
export function StoryPage({ day, id, version }: { day?: string; id?: string; version: string }) {
  const { data, failed } = useData<Story[]>(day ? `stories/${day}.json` : null, version);
  if (!data) return <Notice failed={failed} />;
  const story = data.find((s) => s.id === id);
  return (
    <>
      <BackLink href="#/today">Today's news</BackLink>
      {story ? (
        <div className={`story-page ${story.section}`}>
          <StoryText story={story} />
        </div>
      ) : (
        <p>This story is no longer kept.</p>
      )}
    </>
  );
}
