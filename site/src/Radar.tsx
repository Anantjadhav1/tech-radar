// The first box on the front page: today's stories on a radar. The closer a dot is to
// the bottom middle, the more important the story, and its colour is its topic.
import { useState, type CSSProperties } from "react";
import { headline, type Story } from "./data";
import { SECTION_IDS } from "./format";

const WIDEST = 82;
const SLICE = (2 * WIDEST) / SECTION_IDS.length;

function place(story: Story, stories: Story[]) {
  const neighbours = stories.filter((s) => s.section === story.section);
  const position = (neighbours.indexOf(story) + 1) / (neighbours.length + 1);
  // From far left over 0 (straight up) to far right.
  const angle = (SECTION_IDS.indexOf(story.section) + position) * SLICE - WIDEST;
  // Scores of chosen stories usually lie between 5 and 9.
  const distance = Math.min(92, Math.max(34, 34 + (9 - story.score) * 19));
  const radians = (angle * Math.PI) / 180;
  return { angle, x: Math.sin(radians) * distance, y: Math.cos(radians) * distance };
}

interface RadarProps {
  stories: Story[];
  base: string;
  title: string;
  note: string;
}

export function Radar({ stories, base, title, note }: RadarProps) {
  const [pointed, setPointed] = useState("");
  return (
    <section className="radar">
      <h1>{title.replace(", ", ",\n")}</h1>
      <p>{pointed || note}</p>
      <div className="dome">
        <i />
        <i />
        <i />
        <div className="sweep" />
        {stories.map((story) => {
          const { angle, x, y } = place(story, stories);
          return (
            <a
              key={story.id}
              className={story.section}
              href={`#/${base}/${story.id}`}
              aria-label={headline(story)}
              onPointerEnter={() => setPointed(headline(story))}
              onPointerLeave={() => setPointed("")}
              onFocus={() => setPointed(headline(story))}
              onBlur={() => setPointed("")}
              style={
                {
                  left: `${50 + x / 2}%`,
                  bottom: `${y}%`,
                  // One of the two arms passes every 5 seconds.
                  "--delay": `${((angle + 180) % 180) / 36 - 5}s`,
                } as CSSProperties
              }
            />
          );
        })}
      </div>
    </section>
  );
}
