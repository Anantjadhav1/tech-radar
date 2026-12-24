import { useState } from "react";
import { useData, type Index, type SearchLine, type Story } from "../data";
import { longDay, plainDay } from "../format";
import { useProgress } from "../progress";
import { Notice, SectionName, StoryView } from "../ui";

const MOST_RESULTS = 60;

export function Archive({ index }: { index: Index }) {
  const { data, failed } = useData<SearchLine[]>("search.json", index.updated);
  const saved = Object.entries(useProgress().saved);
  const [words, setWords] = useState("");
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  const results = (data ?? []).filter((line) => {
    const text = `${line.headline} ${line.organisation}`.toLowerCase();
    return wanted.every((word) => text.includes(word));
  });

  return (
    <section className="band">
      <h1>Archive</h1>
      <div className="filters">
        <label htmlFor="archive-search">Search all explained stories</label>
        <input
          id="archive-search"
          type="search"
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
      </div>
      {wanted.length > 0 ? (
        <>
          {!data && <Notice failed={failed} />}
          <p role="status">
            {results.length === 1 ? "1 story" : `${results.length} stories`} found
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
        </>
      ) : (
        <div className="columns">
          <div>
            <h2>Daily editions</h2>
            <ul className="lines">
              {index.editions.map((day) => (
                <li key={day}>
                  <a href={`#/archive/${day}`}>{longDay(day)}</a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Your saved stories</h2>
            {saved.length === 0 && <p>Press Save on a story and it will wait for you here.</p>}
            <ul className="lines">
              {saved.reverse().map(([id, story]) => (
                <li key={id}>
                  <a href={`#/story/${story.day}/${id}`}>{story.headline}</a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

export function StoryPage({ day, id, version }: { day?: string; id?: string; version: string }) {
  const { data, failed } = useData<Story[]>(day ? `stories/${day}.json` : null, version);
  if (!data) return <Notice failed={failed} />;
  const story = data.find((s) => s.id === id);
  return (
    <section className="band">
      {story ? <StoryView story={story} startOpen /> : <p>This story is no longer kept.</p>}
      <p>
        <a href="#/today">Read today's edition</a>
      </p>
    </section>
  );
}
