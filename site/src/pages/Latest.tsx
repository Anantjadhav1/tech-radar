import { useEffect, useRef, useState } from "react";
import { useData, type Story } from "../data";
import { indianDate, longDay, time } from "../format";
import { Notice, StoryBox, StoryReader, Title } from "../ui";

const LAST_VISIT = "tech-radar-last-visit";
const PAGE = 24;

export function Latest({ version, open }: { version: string; open?: string }) {
  const { data, failed } = useData<Story[]>("live.json", version);
  const [shown, setShown] = useState(PAGE);
  const lastVisit = useRef(localStorage.getItem(LAST_VISIT) ?? "");
  useEffect(() => {
    localStorage.setItem(LAST_VISIT, new Date().toISOString());
  }, [version]);
  if (!data) return <Notice failed={failed} />;

  // Stories found by the same run share the same moment.
  const groups = new Map<string, Story[]>();
  for (const s of data.slice(0, shown)) {
    groups.set(s.first_seen, [...(groups.get(s.first_seen) ?? []), s]);
  }
  const fresh = lastVisit.current ? data.filter((s) => s.first_seen > lastVisit.current).length : 0;
  return (
    <>
      <Title
        tone="latest"
        note={
          fresh > 0
            ? `${fresh} new since your last visit`
            : "Newest first. This page updates by itself about every two hours."
        }
      >
        Latest news
      </Title>
      {[...groups].map(([moment, group]) => (
        <section key={moment}>
          <div className="row-title">
            <h2>
              {time(moment)}, {longDay(indianDate(new Date(moment)))}
            </h2>
          </div>
          <div className="boxes">
            {group.map((story) => (
              <StoryBox key={story.id} story={story} base="latest" />
            ))}
          </div>
        </section>
      ))}
      {data.length > shown && (
        <div className="actions">
          <button onClick={() => setShown(shown + PAGE)}>Show older stories</button>
        </div>
      )}
      <StoryReader stories={data} open={open} base="latest" />
    </>
  );
}
