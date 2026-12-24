import { useData, type Index, type Run, type SourceStatus } from "../data";
import { ago, shortDate, time } from "../format";
import { Notice } from "../ui";

const LATE_AFTER_HOURS = 11;

export function Status({ index }: { index: Index }) {
  const { data: runs, failed } = useData<Run[]>("runs.json", index.updated);
  const { data: status } = useData<SourceStatus>("status.json", index.updated);
  if (!runs || !status) return <Notice failed={failed} />;

  const last = runs[0];
  // The longest normal gap is the night, from 10:17 PM to 6:17 AM.
  const late = Date.now() - Date.parse(index.updated) > LATE_AFTER_HOURS * 3600_000;
  const broken = status.sources.filter((s) => !s.ok);
  const requests = Object.entries(last.ai_requests_today ?? {});

  return (
    <>
      <section className="band hero">
        <div>
          <h1>
            {late ? "Updates have stopped" : last.ok ? "Everything is working" : "The last update had a problem"}
          </h1>
          <p>
            The last update finished {ago(index.updated)}. Updates run about every two hours from 6:17 AM
            to 10:17 PM Indian time, on GitHub's computers. GitHub can start them late when it is busy.
          </p>
        </div>
        <dl className="figures">
          <div>
            <dd>
              {last.sources_ok}/{last.sources_total}
            </dd>
            <dt>sources working</dt>
          </div>
          <div>
            <dd>{last.new_stories}</dd>
            <dt>new stories last time</dt>
          </div>
          <div>
            <dd>{requests.reduce((sum, [, count]) => sum + count, 0)}</dd>
            <dt>free AI requests used today</dt>
          </div>
        </dl>
      </section>
      <section className="band">
        <h2>Recent updates</h2>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>Started</th>
                <th>New</th>
                <th>Explained</th>
                <th>Checked</th>
                <th>Corrected</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {runs.slice(0, 20).map((run) => (
                <tr key={run.started}>
                  <td>
                    {shortDate(run.started)}, {time(run.started)}
                  </td>
                  <td>{run.new_stories}</td>
                  <td>{run.explained ?? "None"}</td>
                  <td>{run.checked ?? "None"}</td>
                  <td>{run.corrections ?? "None"}</td>
                  <td>
                    {run.ok ? "Worked" : "Failed"}
                    {run.problems.length > 0 && (
                      <details>
                        <summary>
                          {run.problems.length === 1 ? "1 note" : `${run.problems.length} notes`}
                        </summary>
                        <ul>
                          {run.problems.map((problem) => (
                            <li key={problem}>{problem}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="band">
        <h2>
          {broken.length === 0
            ? "All news sources answered"
            : `Not answering: ${broken.map((s) => s.name).join(", ")}`}
        </h2>
        <ul className="source-list">
          {status.sources.map((s) => (
            <li key={s.id}>
              <span>{s.name}</span>
              <span>{s.ok ? `${s.recent} in the last day` : s.error}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
