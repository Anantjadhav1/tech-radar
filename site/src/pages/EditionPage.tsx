// The edition of one day, split into the same separate parts as the rest of the website.
import { useEffect } from "react";
import { useData, useEdition, type Index, type Question } from "../data";
import { longDay, SECTION_IDS, SECTIONS } from "../format";
import { markOpened, useProgress } from "../progress";
import { Notice, PageHead, StoryView, Tabs } from "../ui";
import { pickQuestions, QuestionList } from "./Interview";
import { learningOf, Revision, TopicOfTheDay } from "./Learn";
import { TopStories } from "./News";
import { ProjectList } from "./Projects";

const TABS = {
  news: "Top stories",
  more: "More news",
  learn: "Learn",
  revision: "Quick revision",
  interview: "Interview",
  projects: "Projects",
};

export function EditionPage({ index, day, tab = "news" }: { index: Index; day: string; tab?: string }) {
  const active = tab in TABS ? tab : "news";
  const { data: edition, failed } = useEdition(index, day);
  const { data: bank } = useData<Question[]>("questions.json", index.updated);
  const progress = useProgress();
  const loaded = edition?.date;
  useEffect(() => {
    if (loaded) markOpened(loaded);
  }, [loaded]);
  if (!edition) return <Notice failed={failed} />;
  const learning = learningOf(edition);

  return (
    <>
      <PageHead tone="library" title={longDay(day)}>
        <p>
          The full edition of this day. <a href="#/library/editions">See all editions</a>
        </p>
      </PageHead>
      <Tabs label="Parts of this edition" base={`edition/${day}`} tabs={TABS} active={active} />
      {active === "news" && <TopStories edition={edition} />}
      {active === "more" &&
        SECTION_IDS.map((section) => (
          <div key={section} className={`sheet ${section}`}>
            <h2 className="section-title">{SECTIONS[section].name}</h2>
            {edition.sections[section].map((story) => (
              <StoryView key={story.id} story={story} />
            ))}
            {edition.sections[section].length === 0 && <p>Nothing more in this section.</p>}
          </div>
        ))}
      {active === "learn" &&
        (learning ? <TopicOfTheDay learning={learning} /> : <p className="sheet">No topic on this day.</p>)}
      {active === "revision" &&
        (learning ? <Revision learning={learning} /> : <p className="sheet">No revision on this day.</p>)}
      {active === "interview" && (
        <QuestionList
          title="Questions of this day"
          questions={pickQuestions(bank, edition.questions, progress)}
        />
      )}
      {active === "projects" && <ProjectList projects={edition.projects} />}
    </>
  );
}
