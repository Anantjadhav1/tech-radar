import { useState } from "react";
import { useData, type Edition, type Index, type Question } from "../data";
import { indianDate, TRACKS } from "../format";
import { dueQuestions, exportProgress, importProgress, streak, toggleTrack, useProgress } from "../progress";
import { Notice, QuestionView } from "../ui";

function Backup() {
  const [message, setMessage] = useState("");
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([exportProgress()], { type: "application/json" }));
    link.download = `tech-radar-${indianDate()}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const restore = async (file?: File) => {
    if (!file) return;
    if (!confirm("Replace the progress in this browser with the copy?")) return;
    try {
      importProgress(await file.text());
      setMessage("Your progress is back.");
    } catch {
      setMessage("This file is not a Tech Radar copy. Nothing was changed.");
    }
  };
  return (
    <section className="band">
      <h2>Your progress is private</h2>
      <p>
        It is kept only in this browser. To move it to another phone or laptop, save a copy here and
        open it there.
      </p>
      <div className="actions">
        <button onClick={download}>Save a copy</button>
        <label className="button">
          Open a copy
          <input
            type="file"
            accept="application/json"
            onChange={(event) => restore(event.target.files?.[0])}
          />
        </label>
      </div>
      <p role="status">{message}</p>
    </section>
  );
}

export function Learn({ index }: { index: Index }) {
  const { data: bank, failed } = useData<Question[]>("questions.json", index.updated);
  const day = index.editions[0];
  const { data: edition } = useData<Edition>(day ? `editions/${day}.json` : null, index.updated);
  const progress = useProgress();
  const [track, setTrack] = useState("dsa");
  // Fixed when the page opens, so a question does not vanish while you answer it.
  const [due] = useState(() => dueQuestions(progress.practice, indianDate()));

  if (!bank) return <Notice failed={failed} />;

  const find = (ids: string[]) =>
    ids
      .flatMap((id) => bank.find((q) => q.id === id) ?? [])
      .filter((q) => !progress.skipped.includes(q.track));
  const known = (questions: Question[]) =>
    questions.filter((q) => (progress.practice[q.id]?.step ?? 0) > 0).length;
  const days = streak(progress.activeDays, indianDate());
  const revise = find(due);
  const today = find(edition?.questions ?? []).filter((q) => !due.includes(q.id));

  return (
    <>
      <section className="band hero">
        <div>
          <h1>Interview practice</h1>
          <p>
            Seven questions a day, one from each subject. Questions you did not know come back
            the next day, and the ones you knew come back after 3, 7, 16 and 35 days.
          </p>
          <dl className="figures">
            <div>
              <dd>{days}</dd>
              <dt>{days === 1 ? "day" : "days"} in a row</dt>
            </div>
            <div>
              <dd>{revise.length}</dd>
              <dt>to revise today</dt>
            </div>
            <div>
              <dd>{known(bank)}</dd>
              <dt>of {bank.length} known</dt>
            </div>
          </dl>
        </div>
        <div className="bars">
          <p>Untick a subject to leave it out of your daily questions.</p>
          {Object.entries(TRACKS).map(([id, name]) => {
            const questions = bank.filter((q) => q.track === id);
            const count = known(questions);
            return (
              <div key={id}>
                <label>
                  <input
                    type="checkbox"
                    checked={!progress.skipped.includes(id)}
                    onChange={() => toggleTrack(id)}
                  />
                  {name}
                </label>
                <span>
                  {count} of {questions.length}
                </span>
                <div className="bar">
                  <div style={{ width: `${(100 * count) / questions.length}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {revise.length > 0 && (
        <section className="band">
          <h2>Revise first</h2>
          {revise.map((q) => (
            <QuestionView key={q.id} question={q} />
          ))}
        </section>
      )}
      <section className="band">
        <h2>Today's questions</h2>
        {today.length === 0 && <p>There is nothing new for your subjects today.</p>}
        {today.map((q) => (
          <QuestionView key={q.id} question={q} />
        ))}
      </section>
      <section className="band">
        <h2>All questions</h2>
        <div className="filters">
          <label htmlFor="track">Subject</label>
          <select id="track" value={track} onChange={(event) => setTrack(event.target.value)}>
            {Object.entries(TRACKS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        {bank
          .filter((q) => q.track === track)
          .map((q) => (
            <QuestionView key={q.id} question={q} />
          ))}
      </section>
      <Backup />
    </>
  );
}
