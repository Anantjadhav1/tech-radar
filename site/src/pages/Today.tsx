import { ArrowRight } from "lucide-react";
import { useEffect } from "react";
import { useEdition, type Edition, type Index } from "../data";
import { indianDate, longDay, SECTION_IDS, SECTIONS } from "../format";
import { markOpened } from "../progress";
import { Radar } from "../Radar";
import { Notice, Out, StoryBox, StoryReader } from "../ui";

export function Today({ index, open }: { index: Index; open?: string }) {
  const { data: edition, failed } = useEdition(index);
  if (index.editions.length === 0) {
    return (
      <p className="notice">
        The first edition is being prepared. <a href="#/latest">The latest news</a> is already here.
      </p>
    );
  }
  if (!edition) return <Notice failed={failed} />;
  return <EditionBoxes edition={edition} base="today" open={open} />;
}

/** The boxes of one day. Also used for older days. */
export function EditionBoxes({ edition, base, open }: { edition: Edition; base: string; open?: string }) {
  useEffect(() => markOpened(edition.date), [edition.date]);
  const { top, sections, links_only } = edition;
  const waiting = base === "today" && edition.date !== indianDate();
  const count = top.length === 1 ? "1 big story" : `${top.length} big stories`;
  return (
    <>
      <div className="boxes top-boxes">
        <Radar
          stories={top}
          base={base}
          title={longDay(edition.date)}
          note={waiting ? "The next news edition comes at about 8:30 in the morning." : count}
        />
        {top.map((story, i) => (
          <StoryBox key={story.id} story={story} base={base} strong big={i === 0} />
        ))}
      </div>
      {SECTION_IDS.filter((id) => sections[id].length > 0).map((id) => (
        <section key={id} className={id}>
          <div className="row-title">
            <h2>More in {SECTIONS[id].short}</h2>
            {base === "today" && (
              <a href={`#/${id}`}>
                See all <ArrowRight aria-hidden size={20} />
              </a>
            )}
          </div>
          <div className="boxes">
            {sections[id].map((story) => (
              <StoryBox key={story.id} story={story} base={base} />
            ))}
          </div>
        </section>
      ))}
      {links_only.length > 0 && (
        <section className="also">
          <h2>Also in the news</h2>
          <ul>
            {links_only.map((link) => (
              <li key={link.url}>
                <Out href={link.url}>{link.headline}</Out> <small>{link.source}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      <StoryReader stories={[...top, ...SECTION_IDS.flatMap((id) => sections[id])]} open={open} base={base} />
    </>
  );
}
