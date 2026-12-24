import { useData, useEdition, type DatedProject, type Index, type Project } from "../data";
import { longDay, plainDay } from "../format";
import { Notice, Out, PageHead } from "../ui";

export function Projects({ index }: { index: Index }) {
  const { data: edition, failed } = useEdition(index);
  const { data: all } = useData<DatedProject[]>("chosen-projects.json", index.updated);
  const earlier = (all ?? []).filter((p) => p.day !== edition?.date);
  return (
    <>
      <PageHead tone="projects" title="Projects">
        <p>
          Open-source projects on GitHub that are gaining stars. New and popular does not mean safe,
          so read the code before you run anything.
        </p>
      </PageHead>
      {edition ? (
        <>
          <div className="intro">
            <h2>Chosen on {longDay(edition.date)}</h2>
          </div>
          <ProjectList projects={edition.projects} />
        </>
      ) : (
        <Notice failed={failed} />
      )}
      {earlier.length > 0 && (
        <div className="sheet">
          <h2>Earlier projects</h2>
          <ul className="lines">
            {earlier.map((p) => (
              <li key={p.name}>
                <Out href={p.url}>{p.name}</Out>
                <p>{p.what_it_does}</p>
                <span className="meta">
                  <span>{p.stack}</span>
                  <span>{plainDay(p.day)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function ProjectList({ projects }: { projects: Project[] }) {
  if (projects.length === 0) return <p className="sheet">No project was chosen on this day.</p>;
  return (
    <div className="pair">
      {projects.map((p) => (
        <article key={p.name} className="sheet project">
          <h3>
            <Out href={p.url}>{p.name}</Out>
          </h3>
          <p className="meta">
            <span>{p.stars.toLocaleString("en-IN")} stars</span>
            <span>{p.stack}</span>
          </p>
          <p>{p.what_it_does}</p>
          <p>{p.why_interesting}</p>
          <h4>How to try it</h4>
          <p>{p.how_to_try}</p>
        </article>
      ))}
    </div>
  );
}
