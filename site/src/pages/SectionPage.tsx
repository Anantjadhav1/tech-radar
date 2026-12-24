import { useState } from "react";
import { useData, useEdition, type Index, type Section, type Story } from "../data";
import { SECTIONS } from "../format";
import { Notice, StoryBox, StoryReader, Title } from "../ui";

const PAGE = 24;

/** All news about one topic: today's chosen stories first, then the last two days. */
export function SectionPage({ index, section, open }: { index: Index; section: Section; open?: string }) {
  const { data: edition, failed } = useEdition(index);
  const { data: live } = useData<Story[]>("live.json", index.updated);
  const [shown, setShown] = useState(PAGE);
  if (!edition && index.editions.length > 0) return <Notice failed={failed} />;

  const top = edition?.top.filter((s) => s.section === section) ?? [];
  const chosen = [...top, ...(edition?.sections[section] ?? [])];
  const others = (live ?? []).filter(
    (s) => s.section === section && !chosen.some((c) => c.id === s.id),
  );
  const all = [...chosen, ...others];
  return (
    <>
      <Title tone={section} note={`${all.length === 1 ? "1 story" : `${all.length} stories`} from the last two days`}>
        {SECTIONS[section].name}
      </Title>
      <div className="boxes">
        {all.slice(0, shown).map((story) => (
          <StoryBox key={story.id} story={story} base={section} strong={top.includes(story)} />
        ))}
      </div>
      {all.length === 0 && <p>There is no significant news here today.</p>}
      {all.length > shown && (
        <div className="actions">
          <button onClick={() => setShown(shown + PAGE)}>Show more stories</button>
        </div>
      )}
      <StoryReader stories={all} open={open} base={section} />
    </>
  );
}
