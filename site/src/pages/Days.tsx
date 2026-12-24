import { useEdition, type Index } from "../data";
import { longDay } from "../format";
import { useProgress } from "../progress";
import { BackLink, Notice, Title } from "../ui";
import { EditionBoxes } from "./Today";

export function Days({ index }: { index: Index }) {
  const opened = useProgress().opened;
  return (
    <>
      <Title tone="latest">Older days</Title>
      <ul className="lines">
        {index.editions.map((day) => (
          <li key={day}>
            <a href={`#/day/${day}`}>{longDay(day)}</a>
            {!opened.includes(day) && <span className="line-note">Not opened yet</span>}
          </li>
        ))}
      </ul>
    </>
  );
}

export function Day({ index, day, open }: { index: Index; day: string; open?: string }) {
  const { data: edition, failed } = useEdition(index, day);
  if (!edition) return <Notice failed={failed} />;
  return (
    <>
      <BackLink href="#/day">Older days</BackLink>
      <EditionBoxes edition={edition} base={`day/${day}`} open={open} />
    </>
  );
}
