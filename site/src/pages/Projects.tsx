import { useData, useEdition, type DatedProject, type Index } from "../data";
import { shorten } from "../format";
import { Box, Notice, ProjectText, Reader, Title } from "../ui";

export function Projects({ index, open }: { index: Index; open?: string }) {
  const { data: edition } = useEdition(index);
  const { data: projects, failed } = useData<DatedProject[]>("chosen-projects.json", index.updated);
  if (!projects) return <Notice failed={failed} />;
  // A name such as "owner/project" holds a slash, which would split the address.
  const address = (name: string) => encodeURIComponent(name);
  const position = projects.findIndex((p) => p.name === open);
  const next = projects[position + 1];
  return (
    <>
      <Title tone="projects" note="Open-source projects on GitHub that are gaining stars quickly">
        Projects
      </Title>
      <div className="boxes">
        {projects.map((p) => (
          <Box
            key={p.name}
            tone="projects"
            tag="GitHub"
            title={p.name.split("/")[1]}
            summary={shorten(p.what_it_does)}
            href={`#/projects/${address(p.name)}`}
            strong={p.day === edition?.date}
          />
        ))}
      </div>
      {position >= 0 && (
        <Reader tone="projects" base="projects" next={next && address(next.name)}>
          <ProjectText key={open} project={projects[position]} />
        </Reader>
      )}
    </>
  );
}
