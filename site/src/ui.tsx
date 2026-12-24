// Pieces that several pages share: the news box, and the reader that opens from it.
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { explained, headline, type Project, type Story } from "./data";
import { indianDate, plainDay, SECTIONS, shortDate, shorten, SUPPORT, time } from "./format";
import { markRead, toggleSaved, useProgress } from "./progress";

export function Notice({ failed }: { failed: boolean }) {
  return (
    <p className="notice" role="status">
      {failed ? "This could not be loaded. Check your connection and open the page again." : "Loading"}
    </p>
  );
}

const isWebAddress = (href: string) => /^https?:\/\//.test(href);

/** Opens in a new tab. Anything that is not a normal web address stays plain text. */
export function Out({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (!isWebAddress(href)) return <>{children}</>;
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

interface BoxProps {
  // Chooses the colour: a section, or "project".
  tone: string;
  // The topic shown in the top right corner.
  tag: string;
  title: string;
  summary: string;
  href: string;
  isRead?: boolean;
  // Strong colour for the day's chosen stories, a light tint for the rest.
  strong?: boolean;
  big?: boolean;
}

/** One box: heading, short summary, "Read more", and the topic in the corner. */
export function Box({ tone, tag, title, summary, href, isRead, strong, big }: BoxProps) {
  const outside = isWebAddress(href);
  const Arrow = outside ? ArrowUpRight : ArrowRight;
  const opens = outside || href.startsWith("#/");
  return (
    <article className={`box ${tone}${strong ? " strong" : ""}${big ? " big" : ""}`}>
      <div>
        <span className="corner">
          <span className="tag">{tag}</span>
        </span>
        <h3>{title}</h3>
        {summary && <p>{summary}</p>}
      </div>
      {opens && (
        <a
          className="more"
          href={href}
          aria-label={`Read more: ${title}`}
          {...(outside && { target: "_blank", rel: "noopener noreferrer" })}
        >
          {isRead ? "Read again" : "Read more"} <Arrow aria-hidden size={20} />
        </a>
      )}
    </article>
  );
}

interface StoryBoxProps {
  story: Story;
  // The address of the page the box is on. The story opens on top of it.
  base: string;
  strong?: boolean;
  big?: boolean;
}

export function StoryBox({ story, base, strong, big }: StoryBoxProps) {
  const isRead = story.id in useProgress().read;
  const e = explained(story);
  return (
    <Box
      tone={story.section}
      tag={SECTIONS[story.section].short}
      title={headline(story)}
      summary={shorten(e ? e.what_happened : story.articles[0].summary, big ? 420 : 190)}
      // Stories the AI has not explained open at their source.
      href={e ? `#/${base}/${story.id}` : story.articles[0].url}
      isRead={isRead}
      strong={strong}
      big={big}
    />
  );
}

interface ReaderProps {
  tone: string;
  // The page behind the reader, and the next thing to read.
  base: string;
  next?: string;
  children: ReactNode;
}

/** A panel over the page. The address changes with it, so Back closes it and it can be shared. */
export function Reader({ tone, base, next, children }: ReaderProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const panel = dialog.current;
    const page = document.documentElement;
    // The page behind loses its scrollbar. An equal margin keeps it from jumping.
    page.style.paddingRight = `${innerWidth - page.clientWidth}px`;
    panel?.showModal();
    return () => {
      page.style.paddingRight = "";
      // Closing it before it disappears gives the keyboard back to the box it came from.
      panel?.close();
    };
  }, []);
  useEffect(() => {
    dialog.current?.scrollTo(0, 0);
  }, [children]);
  const go = (address: string) => location.replace(`#/${address}`);
  return (
    <dialog
      ref={dialog}
      className={`reader ${tone}`}
      aria-label="Story"
      onCancel={(event) => {
        event.preventDefault();
        go(base);
      }}
      onClick={(event) => event.target === dialog.current && go(base)}
    >
      <div className="reader-bar">
        <button onClick={() => go(base)}>
          <X aria-hidden size={20} /> Close
        </button>
        {next && (
          <button className="dark" onClick={() => go(`${base}/${next}`)}>
            Next story <ArrowRight aria-hidden size={20} />
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}

/** Opens the story whose id is in the address, if it is one of these. */
export function StoryReader({ stories, open, base }: { stories: Story[]; open?: string; base: string }) {
  const readable = stories.filter(explained);
  const position = readable.findIndex((s) => s.id === open);
  if (position < 0) return null;
  const story = readable[position];
  return (
    <Reader tone={story.section} base={base} next={readable[position + 1]?.id}>
      <StoryText key={story.id} story={story} />
    </Reader>
  );
}

function Part({ title, children }: { title: string; children: string }) {
  if (!children) return null;
  return (
    <>
      <h3>{title}</h3>
      <p>{children}</p>
    </>
  );
}

export function StoryText({ story }: { story: Story }) {
  const saved = story.id in useProgress().saved;
  const day = indianDate(new Date(story.first_seen));
  const e = explained(story);
  useEffect(() => markRead(story.id), [story.id]);

  return (
    <article className="text">
      <header>
        <span className="tag">{SECTIONS[story.section].short}</span>
        <h2>{headline(story)}</h2>
        <p>{e?.what_happened ?? story.articles[0].summary}</p>
      </header>
      <div className="text-body">
        {e && (
          <>
            <Part title="Why it matters">{e.why_it_matters}</Part>
            <Part title="How it works">{e.how_it_works}</Part>
            <Part title="Where it is used">{e.real_use}</Part>
            <Part title="Effect on the industry">{e.industry_impact}</Part>
            <Part title="What you can do with it">{e.for_you}</Part>
            {e.terms.length > 0 && (
              <>
                <h3>Words to know</h3>
                <dl>
                  {e.terms.map((t) => (
                    <div key={t.term}>
                      <dt>{t.term}</dt>
                      <dd>{t.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {e.resources.length > 0 && (
              <>
                <h3>Code and papers</h3>
                <ul>
                  {e.resources.map((url) => (
                    <li key={url}>
                      <Out href={url}>{url.replace(/^https:\/\/(www\.)?/, "")}</Out>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        <h3>{story.articles.length > 1 ? "Sources" : "Source"}</h3>
        <ul className="sources">
          {story.articles.map((a) => (
            <li key={a.url}>
              <Out href={a.url}>
                <strong>{a.source_name}</strong> {a.title}
              </Out>
            </li>
          ))}
        </ul>
        <p className="small">
          {SUPPORT[story.support]}. {story.date_kind === "published" ? "Published" : "Shared"}{" "}
          {shortDate(story.date)}, {time(story.date)}.{" "}
          {e?.event_date && `It happened on ${plainDay(e.event_date)}. `}
          {e &&
            (story.checked_by
              ? "Written by AI from the source and checked by a second AI. Mistakes are still possible."
              : "Written by AI from the source and not checked yet.")}
        </p>
        <div className="actions">
          <button
            className={saved ? "dark" : undefined}
            aria-pressed={saved}
            onClick={() => toggleSaved(story.id, day, headline(story), story.section)}
          >
            {saved ? "Saved" : "Save"}
          </button>
          <Share title={headline(story)} address={`story/${day}/${story.id}`} />
        </div>
      </div>
    </article>
  );
}

export function ProjectText({ project }: { project: Project }) {
  return (
    <article className="text">
      <header>
        <span className="tag">GitHub</span>
        <h2>{project.name}</h2>
        <p>{project.what_it_does}</p>
      </header>
      <div className="text-body">
        <Part title="Why it is interesting">{project.why_interesting}</Part>
        <Part title="How to try it">{project.how_to_try}</Part>
        <Part title="Made with">{project.stack}</Part>
        <h3>Source</h3>
        <ul className="sources">
          <li>
            <Out href={project.url}>
              <strong>GitHub</strong> {project.name}, {project.stars.toLocaleString("en-IN")} stars
            </Out>
          </li>
        </ul>
        <p className="small">
          Written by AI from the project's own page. New and popular does not mean safe, so read the
          code before you run anything.
        </p>
      </div>
    </article>
  );
}

function Share({ title, address }: { title: string; address: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = new URL(`#/${address}`, location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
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

/** The coloured title of a page. */
export function Title({ tone, children, note }: { tone: string; children: string; note?: ReactNode }) {
  return (
    <div className={`title ${tone}`}>
      <h1>{children}</h1>
      {note && <p>{note}</p>}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <a className="back" href={href}>
      <ArrowLeft aria-hidden size={20} /> {children}
    </a>
  );
}
