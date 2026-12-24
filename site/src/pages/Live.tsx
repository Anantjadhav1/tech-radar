import { useEffect, useRef, useState } from "react";
import { headline, useData, type Section, type Story } from "../data";
import { longDay, indianDate, SECTION_IDS, SECTIONS, time } from "../format";
import { Notice, StoryView } from "../ui";

const LAST_VISIT = "tech-radar-last-visit";
const FILTER = "tech-radar-sections";
const PAGE = 40;

function readFilter(): Section[] {
  const saved = (localStorage.getItem(FILTER) ?? "").split(",");
  return SECTION_IDS.filter((s) => saved.includes(s));
}

export function Live({ version }: { version: string }) {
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
  for (const s of stories.slice(0, shown)) groups.set(s.first_seen, [...(groups.get(s.first_seen) ?? []), s]);
  const isFresh = (s: Story) => lastVisit.current !== "" && s.first_seen > lastVisit.current;
  const freshCount = data.filter(isFresh).length;

  return (
    <section className="band">
      <h1>Live</h1>
      <p>
        News from the last two days, newest first. It updates by itself about every two hours
        {freshCount > 0 && `, and ${freshCount} arrived since your last visit`}.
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
      {[...groups].map(([moment, group]) => (
        <div key={moment} className="more">
          <h2>
            {time(moment)}
            <small>{longDay(indianDate(new Date(moment)))}</small>
          </h2>
          <div>
            {group.map((story) => (
              <StoryView key={story.id} story={story} fresh={isFresh(story)} />
            ))}
          </div>
        </div>
      ))}
      {stories.length > shown && (
        <div className="actions">
          <button onClick={() => setShown(shown + PAGE)}>Show older stories</button>
        </div>
      )}
      {stories.length === 0 && <p>No story matches. Try fewer words or sections.</p>}
    </section>
  );
}
