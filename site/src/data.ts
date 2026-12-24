// What the Python side writes, and how the pages load it.
import { useEffect, useState } from "react";

export type Section = "ai" | "inventions" | "developer" | "security" | "business";

export interface Explanation {
  headline: string;
  organisation: string;
  event_date: string;
  what_happened: string;
  why_it_matters: string;
  how_it_works: string;
  real_use: string;
  industry_impact: string;
  for_you: string;
  subject: string;
  subject_link: string;
  terms: { term: string; meaning: string }[];
  resources: string[];
}

export interface Story {
  id: string;
  first_seen: string;
  // The original headline. The simpler one is in the explanation.
  headline: string;
  date: string;
  date_kind: "published" | "listed";
  support: "official" | "multiple" | "single";
  section: Section;
  score: number;
  // An empty object until the AI has explained the story.
  explanation: Explanation | Record<string, never>;
  checked_by: string;
  articles: { source_name: string; title: string; url: string; summary: string }[];
}

export interface Project {
  name: string;
  url: string;
  stars: number;
  stack: string;
  what_it_does: string;
  why_interesting: string;
  how_to_try: string;
}

/** A project from an earlier day, in the list of all chosen projects. */
export type DatedProject = Project & { day: string };

export interface Topic {
  id: string;
  name: string;
  subject: string;
  url: string;
}

/** `day` is empty until the topic has been the topic of the day. */
export type DatedTopic = Topic & { day: string };

export interface Learning {
  topic: Topic;
  why_learn: string;
  prerequisites: string;
  task: string;
  minutes: number;
  facts: string[];
  terms: { term: string; meaning: string }[];
  question: string;
  trend: string;
  closing_line: string;
}

export interface Edition {
  date: string;
  window_start: string;
  window_end: string;
  top: Story[];
  sections: Record<Section, Story[]>;
  links_only: { headline: string; url: string; source: string }[];
  projects: Project[];
  learning: Learning | Record<string, never>;
  questions: string[];
}

export interface Question {
  id: string;
  track: string;
  topic: string;
  level: "Easy" | "Medium" | "Hard";
  question: string;
  idea: string;
  answer: string;
  example: string;
  follow_up: string;
}

export interface Run {
  started: string;
  ok: boolean;
  seconds: number;
  problems: string[];
  sources_ok: number;
  sources_total: number;
  new_stories: number;
  // Missing when the AI could not be reached at all.
  explained?: number;
  checked?: number;
  corrections?: number;
  ai_requests_today?: Record<string, number>;
}

export interface SourceStatus {
  sources: { id: string; name: string; ok: boolean; error: string; recent: number }[];
}

export interface Index {
  updated: string;
  editions: string[];
}

export interface SearchLine {
  id: string;
  day: string;
  section: Section;
  headline: string;
  organisation: string;
}

export function explained(story: Story): Explanation | null {
  return "headline" in story.explanation ? (story.explanation as Explanation) : null;
}

export function headline(story: Story): string {
  return explained(story)?.headline ?? story.headline;
}

async function load<T>(path: string, version: string): Promise<T> {
  // The version makes browsers fetch a file again only after it has changed.
  const reply = await fetch(`data/${path}?v=${encodeURIComponent(version)}`);
  if (!reply.ok) throw new Error(`${path}: ${reply.status}`);
  return reply.json();
}

export interface Loaded<T> {
  data: T | null;
  failed: boolean;
}

// Files already loaded, so that changing the page does not show "Loading" again.
const loadedFiles = new Map<string, unknown>();

/** Load one data file, and load it again when `version` changes. */
export function useData<T>(path: string | null, version: string): Loaded<T> {
  const [state, setState] = useState<Loaded<T> & { path: string | null }>({
    data: null,
    failed: false,
    path: null,
  });
  const known = () => ((path && loadedFiles.get(path)) as T | undefined) ?? null;
  useEffect(() => {
    if (!path || !version) return;
    let current = true;
    load<T>(path, version)
      .then((data) => {
        loadedFiles.set(path, data);
        if (current) setState({ data, failed: false, path });
      })
      // While offline, keep showing what was loaded before.
      .catch(() => current && setState({ data: known(), failed: true, path }));
    return () => {
      current = false;
    };
  }, [path, version]);
  if (state.path === path) return state;
  return { data: known(), failed: false };
}

/** The edition of one day, or the newest one. */
export function useEdition(index: Index, day = index.editions[0]): Loaded<Edition> {
  return useData<Edition>(day ? `editions/${day}.json` : null, index.updated);
}

const CHECK_EVERY = 3 * 60 * 1000;

/** Watch the small index file, which changes after every news update. */
export function useIndex(): Loaded<Index> {
  const [state, setState] = useState<Loaded<Index>>({ data: null, failed: false });
  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      load<Index>("index.json", String(Date.now()))
        .then((data) =>
          setState((old) => (old.data?.updated === data.updated ? old : { data, failed: false })),
        )
        .catch(() => setState((old) => (old.data ? old : { data: null, failed: true })));
    };
    check();
    const timer = setInterval(check, CHECK_EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return state;
}
