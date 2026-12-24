import { useEffect } from "react";
import { useData, type Edition, type Index, type Learning, type Question } from "../data";
import { indianDate, longDay, SECTION_IDS, SECTIONS, shortDate, time } from "../format";
import { markOpened, missedEditions, useProgress } from "../progress";
import { Radar } from "../Radar";
import { Notice, Out, QuestionView, StoryView } from "../ui";

function show(id: string) {
  const story = document.getElementById(id);
  story?.scrollIntoView({ block: "start" });
  // Opening the story also moves the keyboard there.
  const button = story?.querySelector<HTMLButtonElement>("[aria-expanded]");
  button?.focus({ preventScroll: true });
  if (button?.getAttribute("aria-expanded") === "false") button.click();
}

function LearnToday({ learning }: { learning: Learning }) {
  return (
    <>
      <section className="band learn-today" id="learn">
        <div>
          <h2>Learn today: {learning.topic.name}</h2>
          <p>{learning.why_learn}</p>
        </div>
        <dl>
          <div>
            <dt>Know first</dt>
            <dd>{learning.prerequisites}</dd>
          </div>
          <div>
            <dt>Try it, about {learning.minutes} minutes</dt>
            <dd>{learning.task}</dd>
          </div>
          <div>
            <dt>Read</dt>
            <dd>
              <Out href={learning.topic.url}>{new URL(learning.topic.url).host}</Out>
            </dd>
          </div>
        </dl>
      </section>
      <section className="band" id="revision">
        <h2>Quick revision</h2>
        <div className="columns">
          <div>
            <h3>Three facts to remember</h3>
            <ul>
              {learning.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Terms</h3>
            <dl>
              {learning.terms.map((t) => (
                <div key={t.term}>
                  <dt>{t.term}</dt>
                  <dd>{t.meaning}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3>Answer this yourself</h3>
            <p>{learning.question}</p>
            <h3>Trend to watch</h3>
            <p>{learning.trend}</p>
          </div>
        </div>
        <p className="closing">{learning.closing_line}</p>
      </section>
    </>
  );
}

export function Today({ index, day, past = false }: { index: Index; day?: string; past?: boolean }) {
  const { data: edition, failed } = useData<Edition>(day ? `editions/${day}.json` : null, index.updated);
  const { data: bank } = useData<Question[]>("questions.json", index.updated);
  const progress = useProgress();

  const loaded = edition?.date;
  useEffect(() => {
    if (loaded) markOpened(loaded);
  }, [loaded]);

  if (!day) return <p className="notice">The first edition is being prepared. The Live page already has news.</p>;
  if (!edition) return <Notice failed={failed} />;

  const questions = edition.questions
    .flatMap((id) => bank?.find((q) => q.id === id) ?? [])
    .filter((q) => !progress.skipped.includes(q.track));
  const missed = past ? [] : missedEditions(index.editions, progress.opened, day);
  const learning = "topic" in edition.learning ? (edition.learning as Learning) : null;
  const read = edition.top.filter((s) => s.id in progress.read).length;
  const early = !past && day !== indianDate();

  return (
    <>
      <section className="band hero">
        <div>
          <p className="date">{longDay(day)}</p>
          <h1>
            {edition.top.length === 1 ? "One story" : `${edition.top.length} stories`} worth knowing
            {past ? "" : " today"}
          </h1>
          <p>
            Chosen from everything published between {time(edition.window_start)} on{" "}
            {shortDate(edition.window_start)} and {time(edition.window_end)} on{" "}
            {shortDate(edition.window_end)}.{" "}
            {read > 0 && `You have read ${read} of ${edition.top.length}.`}
          </p>
          {early && <p>This is the latest edition. The next one comes at about 8:30 in the morning.</p>}
          {missed.length > 0 && (
            <p>
              You have not opened{" "}
              {missed.map((other, i) => (
                <span key={other}>
                  {i > 0 && ", "}
                  <a href={`#/archive/${other}`}>{longDay(other)}</a>
                </span>
              ))}
              .
            </p>
          )}
          <nav aria-label="Parts of this edition" className="parts">
            {[
              ["top", "Top stories"],
              ["more", "More by section"],
              ["projects", "Open-source projects"],
              ["learn", "Learn today"],
              ["revision", "Quick revision"],
              ["questions", "Interview questions"],
            ].map(([id, name]) => (
              <button key={id} onClick={() => document.getElementById(id)?.scrollIntoView()}>
                {name}
              </button>
            ))}
          </nav>
        </div>
        <Radar stories={edition.top} onPick={(id) => show(`story-${id}`)} />
      </section>

      <section className="band" id="top">
        <h2>Top stories</h2>
        {edition.top.map((story, i) => (
          <StoryView key={story.id} story={story} number={i + 1} />
        ))}
        {edition.top.length === 0 && <p>There was no significant news in this period.</p>}
      </section>

      <section className="band" id="more">
        <h2>More by section</h2>
        {SECTION_IDS.map((section) => (
          <div key={section} className={`more ${section}`}>
            <h3>{SECTIONS[section].name}</h3>
            <div>
              {edition.sections[section].map((story) => (
                <StoryView key={story.id} story={story} />
              ))}
              {edition.sections[section].length === 0 && (
                <p>
                  {edition.top.some((s) => s.section === section)
                    ? "Nothing more beyond the top stories."
                    : "No significant update."}
                </p>
              )}
            </div>
          </div>
        ))}
        {edition.links_only.length > 0 && (
          <div className="more">
            <h3>Also in the news</h3>
            <div>
              <p>These articles could not be opened by our reader, so there is only a link.</p>
              <ul>
                {edition.links_only.map((link) => (
                  <li key={link.url}>
                    <Out href={link.url}>{link.headline}</Out>, {link.source}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      <section className="band" id="projects">
        <h2>Open-source projects gaining stars</h2>
        <p>New and popular does not mean safe. Read the README and the code before you run anything.</p>
        <div className="projects">
          {edition.projects.map((p) => (
            <article key={p.name}>
              <h3>
                <Out href={p.url}>{p.name}</Out>
              </h3>
              <p className="meta">
                <span>{p.stars.toLocaleString("en-IN")} stars</span>
                <span>{p.stack}</span>
              </p>
              <p>{p.what_it_does}</p>
              <p>{p.why_interesting}</p>
              <p>
                <strong>Try it:</strong> {p.how_to_try}
              </p>
            </article>
          ))}
        </div>
        {edition.projects.length === 0 && <p>No project was chosen today.</p>}
      </section>

      {learning && <LearnToday learning={learning} />}

      <section className="band" id="questions">
        <h2>Interview questions of the day</h2>
        <p>Say your answer aloud first, then compare.</p>
        {questions.map((q) => (
          <QuestionView key={q.id} question={q} />
        ))}
      </section>
    </>
  );
}
