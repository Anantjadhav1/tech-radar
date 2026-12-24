import { useData, useEdition, type DatedTopic, type Edition, type Index, type Learning } from "../data";
import { plainDay } from "../format";
import { toggleFinished, useProgress } from "../progress";
import { Figures, Notice, Out, PageHead, Tabs } from "../ui";

const TABS = { today: "Topic of the day", revision: "Quick revision", topics: "All topics" };

export function learningOf(edition: Edition): Learning | null {
  return "topic" in edition.learning ? (edition.learning as Learning) : null;
}

export function Learn({ index, tab = "today" }: { index: Index; tab?: string }) {
  const active = tab in TABS ? tab : "today";
  const { data: edition, failed } = useEdition(index);
  const { data: topics } = useData<DatedTopic[]>("topics.json", index.updated);
  const finished = useProgress().finished;
  const learning = edition && learningOf(edition);

  return (
    <>
      <PageHead tone="learn" title="Learn">
        <p>One topic a day, chosen to fit the news, with a small exercise you can do for free.</p>
        {topics && (
          <Figures items={[[finished.length, `of ${topics.length} topics finished`]]} />
        )}
      </PageHead>
      <Tabs label="Learning pages" base="learn" tabs={TABS} active={active} />
      {active === "topics" ? (
        topics ? (
          <AllTopics topics={topics} />
        ) : (
          <Notice failed={false} />
        )
      ) : learning ? (
        active === "today" ? (
          <TopicOfTheDay learning={learning} />
        ) : (
          <Revision learning={learning} />
        )
      ) : edition || index.editions.length === 0 ? (
        <p className="sheet">Today's topic is not ready yet. The next update will add it.</p>
      ) : (
        <Notice failed={failed} />
      )}
    </>
  );
}

export function TopicOfTheDay({ learning }: { learning: Learning }) {
  const { topic } = learning;
  const done = useProgress().finished.includes(topic.id);
  return (
    <div className="sheet">
      <p className="meta">
        <span>{topic.subject}</span>
        <span>About {learning.minutes} minutes</span>
      </p>
      <h2 className="big">{topic.name}</h2>
      <p>{learning.why_learn}</p>
      <ol className="steps">
        <li>
          <h3>Know this first</h3>
          <p>{learning.prerequisites}</p>
        </li>
        <li>
          <h3>Read the official guide</h3>
          <p>
            <Out href={topic.url}>Open the guide on {new URL(topic.url).host}</Out>
          </p>
        </li>
        <li>
          <h3>Try it yourself</h3>
          <p>{learning.task}</p>
        </li>
      </ol>
      <div className="actions">
        <button className="main-action" aria-pressed={done} onClick={() => toggleFinished(topic.id)}>
          {done ? "Finished" : "I finished this topic"}
        </button>
      </div>
    </div>
  );
}

export function Revision({ learning }: { learning: Learning }) {
  return (
    <>
      <div className="sheet">
        <h2>Three facts to remember</h2>
        <ol className="facts">
          {learning.facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ol>
      </div>
      <div className="pair">
        <div className="sheet">
          <h2>New terms</h2>
          <dl className="terms">
            {learning.terms.map((t) => (
              <div key={t.term}>
                <dt>{t.term}</dt>
                <dd>{t.meaning}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="sheet">
          <h2>Answer this yourself</h2>
          <p>{learning.question}</p>
          <h2>Trend to watch</h2>
          <p>{learning.trend}</p>
        </div>
      </div>
      <p className="closing">{learning.closing_line}</p>
    </>
  );
}

function AllTopics({ topics }: { topics: DatedTopic[] }) {
  const finished = useProgress().finished;
  const subjects = [...new Set(topics.map((t) => t.subject))];
  return (
    <>
      <div className="intro">
        <h2>All topics</h2>
        <p>Each link opens the official guide. Tick a topic when you have finished it.</p>
      </div>
      <div className="subjects">
        {subjects.map((subject) => (
          <div key={subject} className="sheet">
            <h3>{subject}</h3>
            <ul className="ticks">
              {topics
                .filter((t) => t.subject === subject)
                .map((t) => (
                  <li key={t.id}>
                    <input
                      type="checkbox"
                      aria-label={`Finished: ${t.name}`}
                      checked={finished.includes(t.id)}
                      onChange={() => toggleFinished(t.id)}
                    />
                    <span>
                      <Out href={t.url}>{t.name}</Out>
                      {t.day && <small>Topic of the day on {plainDay(t.day)}</small>}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
