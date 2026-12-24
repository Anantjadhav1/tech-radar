import { ArrowRight } from "lucide-react";
import { useEffect } from "react";
import { headline, useData, useEdition, type Index, type Question } from "../data";
import { indianDate, longDay } from "../format";
import { dueQuestions, markOpened, missedEditions, useProgress } from "../progress";
import { Radar } from "../Radar";
import { Notice } from "../ui";
import { pickQuestions } from "./Interview";
import { learningOf } from "./Learn";

export function Home({ index }: { index: Index }) {
  const { data: edition, failed } = useEdition(index);
  const { data: bank } = useData<Question[]>("questions.json", index.updated);
  const progress = useProgress();
  const loaded = edition?.date;
  useEffect(() => {
    if (loaded) markOpened(loaded);
  }, [loaded]);

  if (index.editions.length === 0) {
    return (
      <p className="notice">
        The first edition is being prepared. <a href="#/news/latest">The latest news</a> is already here.
      </p>
    );
  }
  if (!edition) return <Notice failed={failed} />;

  const today = indianDate();
  const missed = missedEditions(index.editions, progress.opened, edition.date);
  const learning = learningOf(edition);
  const questions = pickQuestions(bank, edition.questions, progress);
  const isDone = (q: Question) => (progress.practice[q.id]?.due ?? "") > today;
  const left = questions.filter((q) => !isDone(q)).length;
  const revise = pickQuestions(
    bank,
    dueQuestions(progress.practice, today).filter((id) => !edition.questions.includes(id)),
    progress,
  ).length;

  return (
    <>
      <div className="intro home-intro">
        <h1>{longDay(edition.date)}</h1>
        {edition.date !== today && (
          <p>This is the latest edition. The next one comes at about 8:30 in the morning.</p>
        )}
        {missed.length > 0 && (
          <p>
            You have not opened{" "}
            {missed.map((other, i) => (
              <span key={other}>
                {i > 0 && ", "}
                <a href={`#/edition/${other}`}>{longDay(other)}</a>
              </span>
            ))}
            .
          </p>
        )}
      </div>
      <div className="tiles">
        <section className="tile news-tile tone-news">
          <div>
            <h2>News</h2>
            <ol>
              {edition.top.slice(0, 4).map((story) => (
                <li key={story.id}>
                  <a href={`#/news/top/${story.id}`}>{headline(story)}</a>
                </li>
              ))}
            </ol>
            {edition.top.length === 0 && <p>There was no significant news in this period.</p>}
            <a className="go" href="#/news">
              Read all {edition.top.length} stories <ArrowRight aria-hidden size={20} />
            </a>
          </div>
          <Radar stories={edition.top} />
        </section>

        <section className="tile tone-learn">
          <h2>Learn</h2>
          <p className="tile-main">{learning ? learning.topic.name : "The topic is not ready yet"}</p>
          {learning && (
            <p>
              {progress.finished.includes(learning.topic.id)
                ? "You finished this topic."
                : `About ${learning.minutes} minutes, with one exercise.`}
            </p>
          )}
          <a className="go cover" href="#/learn">
            Start learning <ArrowRight aria-hidden size={20} />
          </a>
        </section>

        <section className="tile tone-interview">
          <h2>Interview</h2>
          <p className="tile-main">
            {left === 0 ? "All done for today" : `${left} ${left === 1 ? "question" : "questions"} left today`}
          </p>
          <div className="pips" aria-hidden>
            {questions.map((q) => (
              <i key={q.id} className={isDone(q) ? "done" : undefined} />
            ))}
          </div>
          {revise > 0 && <p>And {revise} older to revise.</p>}
          <a className="go cover" href="#/interview">
            Practise now <ArrowRight aria-hidden size={20} />
          </a>
        </section>

        <section className="tile tone-projects">
          <h2>Projects</h2>
          <ul>
            {edition.projects.map((p) => (
              <li key={p.name}>{p.name}</li>
            ))}
          </ul>
          <a className="go cover" href="#/projects">
            See the projects <ArrowRight aria-hidden size={20} />
          </a>
        </section>

        {learning && (
          <section className="tile tone-revision">
            <h2>Quick revision</h2>
            <p>{learning.facts[0]}</p>
            <a className="go cover" href="#/learn/revision">
              Start revising <ArrowRight aria-hidden size={20} />
            </a>
          </section>
        )}
      </div>
    </>
  );
}
