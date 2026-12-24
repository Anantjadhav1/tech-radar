// Small pieces that several pages share.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { explained, headline, type Question, type Section, type Story } from "./data";
import { indianDate, plainDay, SECTIONS, shortDate, SUPPORT, time, TRACKS } from "./format";
import { answer, markRead, toggleSaved, useProgress } from "./progress";

export function Notice({ failed }: { failed: boolean }) {
  return (
    <p className="notice" role="status">
      {failed ? "This could not be loaded. Check your connection and open the page again." : "Loading"}
    </p>
  );
}

/** The coloured top of a page. Each part of the website has its own colour. */
export function PageHead({ tone, title, children }: { tone: string; title: string; children?: ReactNode }) {
  return (
    <div className={`head tone-${tone}`}>
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function Figures({ items }: { items: [value: number | string, label: string][] }) {
  return (
    <dl className="figures">
      {items.map(([value, label]) => (
        <div key={label}>
          <dd>{value}</dd>
          <dt>{label}</dt>
        </div>
      ))}
    </dl>
  );
}

interface TabsProps {
  label: string;
  // The address all tabs share, such as "news".
  base: string;
  tabs: Record<string, string>;
  active: string;
}

/** Links to the separate pages inside one part of the website. */
export function Tabs({ label, base, tabs, active }: TabsProps) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    // On a phone the row is wider than the screen, so bring the open tab into view.
    const row = nav.current;
    const tab = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && tab) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.clientWidth) / 2;
  }, [active]);
  return (
    <nav className="tabs" aria-label={label} ref={nav}>
      {Object.entries(tabs).map(([id, name]) => (
        <a key={id} href={`#/${base}/${id}`} aria-current={id === active ? "page" : undefined}>
          {name}
        </a>
      ))}
    </nav>
  );
}

/** Opens in a new tab. Anything that is not a normal web address stays plain text. */
export function Out({ href, children }: { href: string; children: ReactNode }) {
  if (!/^https?:\/\//.test(href)) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export function SectionName({ section }: { section: Section }) {
  return <span className={`section-name ${section}`}>{SECTIONS[section].short}</span>;
}

function Part({ label, text }: { label: string; text: string }) {
  if (!text) return null;
  return (
    <div>
      <dt>{label}</dt>
      <dd>{text}</dd>
    </div>
  );
}

function Share({ story, day }: { story: Story; day: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = new URL(`#/story/${day}/${story.id}`, location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: headline(story), url });
      } else {
        await navigator.clipboard.writeText(url);
        setDone(true);
      }
    } catch {
      // Closing the share sheet also ends here, and needs no message.
    }
  };
  return <button onClick={share}>{done ? "Link copied" : "Share"}</button>;
}

interface StoryViewProps {
  story: Story;
  number?: number;
  startOpen?: boolean;
  fresh?: boolean;
}

export function StoryView({ story, number, startOpen = false, fresh = false }: StoryViewProps) {
  const [open, setOpen] = useState(startOpen);
  const progress = useProgress();
  const e = explained(story);
  const day = indianDate(new Date(story.first_seen));
  const isSaved = story.id in progress.saved;
  const isRead = story.id in progress.read;

  return (
    <article className={`story ${story.section}`} id={`story-${story.id}`}>
      {number && <span className="number">{number}</span>}
      <div>
        <p className="meta">
          <SectionName section={story.section} />
          {e?.organisation && <span>{e.organisation}</span>}
          {fresh && <strong>New</strong>}
          {isRead && !fresh && <span>Read</span>}
        </p>
        <h3>{e ? e.headline : <Out href={story.articles[0].url}>{story.headline}</Out>}</h3>
        {e && <p>{e.what_happened}</p>}
        {e && open && (
          <>
            <dl>
              <Part label="Why it matters" text={e.why_it_matters} />
              <Part label="How it works" text={e.how_it_works} />
              <Part label="Where it is used" text={e.real_use} />
              <Part label="Impact on the industry" text={e.industry_impact} />
              <Part label="What you can do with it" text={e.for_you} />
              <Part label={`In your course: ${e.subject}`} text={e.subject_link} />
              {e.terms.map((t) => (
                <Part key={t.term} label={`Term: ${t.term}`} text={t.meaning} />
              ))}
            </dl>
            {e.resources.length > 0 && (
              <p>
                Code, models and papers:{" "}
                {e.resources.map((url, i) => (
                  <span key={url}>
                    {i > 0 && ", "}
                    <Out href={url}>{url.replace(/^https:\/\/(www\.)?/, "")}</Out>
                  </span>
                ))}
              </p>
            )}
          </>
        )}
        {e && (
          <div className="actions">
            <button
              className="main-action"
              aria-expanded={open}
              onClick={() => {
                setOpen(!open);
                markRead(story.id);
              }}
            >
              {open ? "Show less" : "Explain it to me"}
            </button>
            <button aria-pressed={isSaved} onClick={() => toggleSaved(story.id, day, e.headline)}>
              {isSaved ? "Saved" : "Save"}
            </button>
            <Share story={story} day={day} />
          </div>
        )}
      </div>
      <aside className="meta">
        <span>
          {story.articles.length > 1 ? "Sources: " : "Source: "}
          {story.articles.map((a, i) => (
            <span key={a.url}>
              {i > 0 && ", "}
              <Out href={a.url}>{a.source_name}</Out>
            </span>
          ))}
        </span>
        <span>
          {story.date_kind === "published" ? "Published" : "Shared"} {shortDate(story.date)},{" "}
          {time(story.date)}
        </span>
        {e?.event_date && <span>Happened {plainDay(e.event_date)}</span>}
        <span>{SUPPORT[story.support]}</span>
        {e && <span>{story.checked_by ? "Facts checked by a second AI" : "Facts not checked yet"}</span>}
      </aside>
    </article>
  );
}

export function QuestionView({ question }: { question: Question }) {
  const [open, setOpen] = useState(false);
  const practice = useProgress().practice[question.id];
  const waiting = practice && practice.due > indianDate();

  return (
    <article className="question">
      <p className="meta">
        <strong>{TRACKS[question.track]}</strong>
        <span>{question.topic}</span>
        <span>{question.level}</span>
      </p>
      <h3>{question.question}</h3>
      {open && (
        <>
          <dl>
            <Part label="The idea in simple words" text={question.idea} />
            <Part label="Answer for the interview" text={question.answer} />
            <div>
              <dt>Example</dt>
              <dd>
                <pre>{question.example.trimEnd()}</pre>
              </dd>
            </div>
            <Part label="They may ask next" text={question.follow_up} />
          </dl>
          <p className="prompt">Did you know it?</p>
        </>
      )}
      <div className="actions">
        {open ? (
          <>
            <button className="main-action" onClick={() => (answer(question.id, true), setOpen(false))}>
              I knew it
            </button>
            <button onClick={() => (answer(question.id, false), setOpen(false))}>Not yet</button>
          </>
        ) : (
          <button className="main-action" onClick={() => setOpen(true)}>
            Show the answer
          </button>
        )}
        {waiting && !open && <span className="meta">Practised. Comes back {plainDay(practice.due)}</span>}
      </div>
    </article>
  );
}
