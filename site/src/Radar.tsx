// The picture on the front page: today's stories on a radar. Each colour is a
// section, and the closer a story is to the middle, the more important it is.
import { headline, type Story } from "./data";
import { SECTION_IDS, SECTIONS } from "./format";

const RADIUS = 190;
const RINGS = [1, 0.75, 0.5, 0.25];
const SLICE = 360 / SECTION_IDS.length;

function point(angle: number, distance: number): [number, number] {
  const radians = ((angle - 90) * Math.PI) / 180;
  return [Math.cos(radians) * distance, Math.sin(radians) * distance];
}

function slicePath(index: number, radius: number): string {
  const [x1, y1] = point(index * SLICE, radius);
  const [x2, y2] = point((index + 1) * SLICE, radius);
  return `M0 0 L${x1} ${y1} A${radius} ${radius} 0 0 1 ${x2} ${y2} Z`;
}

function place(story: Story, stories: Story[]): [number, number] {
  const neighbours = stories.filter((s) => s.section === story.section);
  const position = (neighbours.indexOf(story) + 1) / (neighbours.length + 1);
  // Scores of chosen stories usually lie between 5 and 9.
  const distance = Math.min(166, Math.max(56, 56 + (9 - story.score) * 42));
  return point((SECTION_IDS.indexOf(story.section) + position) * SLICE, distance);
}

export function Radar({ stories, onPick }: { stories: Story[]; onPick: (id: string) => void }) {
  return (
    <figure className="radar">
      <svg viewBox="-280 -218 560 440" role="group" aria-label="Today's top stories by section and importance">
        {SECTION_IDS.map((section, i) => {
          const [x, y] = point((i + 0.5) * SLICE, RADIUS + 14);
          return (
            <g key={section} className={section}>
              {RINGS.map((ring) => (
                <path key={ring} className="slice" d={slicePath(i, RADIUS * ring)} />
              ))}
              <text x={x} y={y + 5} textAnchor={Math.abs(x) < 30 ? "middle" : x > 0 ? "start" : "end"}>
                {SECTIONS[section].short}
              </text>
            </g>
          );
        })}
        <line className="sweep" x1="0" y1="0" x2="0" y2={-RADIUS} />
        {stories.map((story, i) => {
          const [x, y] = place(story, stories);
          return (
            <g
              key={story.id}
              className="blip"
              transform={`translate(${x} ${y})`}
              role="button"
              tabIndex={0}
              aria-label={`Story ${i + 1}: ${headline(story)}`}
              onClick={() => onPick(story.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onPick(story.id);
                }
              }}
            >
              <title>{headline(story)}</title>
              <circle r="22" className="target" />
              <circle r="15" />
              <text textAnchor="middle" y="5.5">
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>The closer to the middle, the more important. Tap a number to read.</figcaption>
    </figure>
  );
}
