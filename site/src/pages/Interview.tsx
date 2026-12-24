import { useState } from "react";
import { useData, useEdition, type Index, type Question } from "../data";
import { indianDate, SHORT_TRACKS, TRACKS } from "../format";
import {
  dueQuestions,
  exportProgress,
  importProgress,
  streak,
  toggleTrack,
  useProgress,
  type Progress,
} from "../progress";
import { Figures, Notice, PageHead, QuestionView, Tabs } from "../ui";

const TABS: Record<string, string> = { today: "Today", ...SHORT_TRACKS, progress: "My progress" };

const known = (questions: Question[], progress: Progress) =>
  questions.filter((q) => (progress.practice[q.id]?.step ?? 0) > 0).length;

/** The questions with these ids, without the subjects you left out. */
export function pickQuestions(bank: Question[] | null, ids: string[], progress: Progress): Question[] {
  return ids
    .flatMap((id) => bank?.find((q) => q.id === id) ?? [])
    .filter((q) => !progress.skipped.includes(q.track));
}

export function Interview({ index, tab = "today" }: { index: Index; tab?: string }) {
  const active = tab in TABS ? tab : "today";
  const { data: bank, failed } = useData<Question[]>("questions.json", index.updated);
  const { data: edition } = useEdition(index);
  const progress = useProgress();
  // Fixed when the page opens, so a question does not vanish while you answer it.
  const [due] = useState(() => dueQuestions(progress.practice, indianDate()));
  if (!bank) return <Notice failed={failed} />;

  const days = streak(progress.activeDays, indianDate());
  const revise = pickQuestions(bank, due, progress);
  const today = pickQuestions(bank, edition?.questions ?? [], progress).filter((q) => !due.includes(q.id));

  return (
    <>
      <PageHead tone="interview" title="Interview">
        <p>
          Seven new questions a day. The ones you did not know come back the next day, and the ones
          you knew come back after 3, 7, 16 and 35 days.
        </p>
        <Figures
          items={[
            [days, `${days === 1 ? "day" : "days"} in a row`],
            [revise.length, "to revise today"],
            [known(bank, progress), `of ${bank.length} known`],
          ]}
        />
      </PageHead>
      <Tabs label="Interview subjects" base="interview" tabs={TABS} active={active} />
      {active === "today" && (
        <>
          {revise.length > 0 && <QuestionList title="Revise first" questions={revise} />}
          <QuestionList title="Today's questions" questions={today}>
            {today.length === 0
              ? "There is nothing new for your subjects today."
              : "Say your answer aloud first, then compare."}
          </QuestionList>
        </>
      )}
      {active === "progress" && <MyProgress bank={bank} />}
      {active in TRACKS && (
        <QuestionList
          key={active}
          title={TRACKS[active]}
          questions={bank.filter((q) => q.track === active)}
        >
          {`You know ${known(bank.filter((q) => q.track === active), progress)} of these ${
            bank.filter((q) => q.track === active).length
          } questions.`}
        </QuestionList>
      )}
    </>
  );
}

interface QuestionListProps {
  title: string;
  questions: Question[];
  children?: string;
}

export function QuestionList({ title, questions, children }: QuestionListProps) {
  return (
    <>
      <div className="intro">
        <h2>{title}</h2>
        {children && <p>{children}</p>}
      </div>
      {questions.length > 0 && (
        <div className="sheet">
          {questions.map((q) => (
            <QuestionView key={q.id} question={q} />
          ))}
        </div>
      )}
    </>
  );
}

function MyProgress({ bank }: { bank: Question[] }) {
  const progress = useProgress();
  return (
    <>
      <div className="sheet bars">
        <h2>Subjects</h2>
        <p>Untick a subject to leave it out of your daily questions.</p>
        {Object.entries(TRACKS).map(([id, name]) => {
          const questions = bank.filter((q) => q.track === id);
          const count = known(questions, progress);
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
      <Backup />
    </>
  );
}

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
    <div className="sheet">
      <h2>Your progress is private</h2>
      <p>
        Practice, finished topics and saved stories are kept only in this browser. To move them to
        another phone or laptop, save a copy here and open it there.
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
    </div>
  );
}
