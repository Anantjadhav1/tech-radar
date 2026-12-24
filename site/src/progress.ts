// Your reading and practice history. It stays in this browser and is never sent
// anywhere, so friends who open the same website each have their own.
import { useSyncExternalStore } from "react";
import { addDays, indianDate } from "./format";

export interface Practice {
  step: number;
  due: string;
}

export interface Progress {
  read: Record<string, string>;
  saved: Record<string, { day: string; headline: string }>;
  practice: Record<string, Practice>;
  activeDays: string[];
  // Dates of the daily editions you have opened.
  opened: string[];
  // Subjects you chose not to practise.
  skipped: string[];
  // Learning topics you marked as finished.
  finished: string[];
}

const KEY = "tech-radar";
const EMPTY: Progress = {
  read: {},
  saved: {},
  practice: {},
  activeDays: [],
  opened: [],
  skipped: [],
  finished: [],
};

/** Days until the next revision. Each correct answer moves one step along. */
export const INTERVALS = [1, 3, 7, 16, 35];

export function nextPractice(old: Practice | undefined, knew: boolean, today: string): Practice {
  const step = knew ? Math.min((old?.step ?? 0) + 1, INTERVALS.length - 1) : 0;
  return { step, due: addDays(today, INTERVALS[step]) };
}

export function dueQuestions(practice: Progress["practice"], today: string): string[] {
  return Object.entries(practice)
    .filter(([, p]) => p.due <= today)
    .sort(([, a], [, b]) => a.due.localeCompare(b.due))
    .map(([id]) => id);
}

/** Days in a row, ending today, or yesterday if today has not started yet. */
export function streak(activeDays: string[], today: string): number {
  const active = new Set(activeDays);
  let day = active.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (active.has(day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

export function parseProgress(text: string): Progress {
  const isObject = (value: unknown) => typeof value === "object" && value !== null;
  const raw = JSON.parse(text);
  if (raw === null || typeof raw !== "object") throw new Error("Not a Tech Radar copy");
  return {
    read: isObject(raw.read) ? raw.read : {},
    saved: isObject(raw.saved) ? raw.saved : {},
    practice: isObject(raw.practice) ? raw.practice : {},
    activeDays: Array.isArray(raw.activeDays) ? raw.activeDays : [],
    opened: Array.isArray(raw.opened) ? raw.opened : [],
    skipped: Array.isArray(raw.skipped) ? raw.skipped : [],
    finished: Array.isArray(raw.finished) ? raw.finished : [],
  };
}

/** Editions of the last week you have not opened, not counting those before you started. */
export function missedEditions(editions: string[], opened: string[], today: string): string[] {
  const first = [...opened].sort()[0];
  if (!first) return [];
  const oldest = addDays(today, -7);
  return editions.filter((day) => day > first && day >= oldest && day < today && !opened.includes(day));
}

function load(): Progress {
  try {
    return parseProgress(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return EMPTY;
  }
}

let current: Progress = EMPTY;
const listeners = new Set<() => void>();

function set(next: Progress, active = false) {
  const today = indianDate();
  if (active && !next.activeDays.includes(today)) {
    next = { ...next, activeDays: [...next.activeDays, today] };
  }
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows may refuse storage. The page still works until it is closed.
  }
  listeners.forEach((listener) => listener());
}

export function startProgress() {
  current = load();
  // Keeps two open tabs in step.
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) {
      current = load();
      listeners.forEach((listener) => listener());
    }
  });
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}

export function markRead(id: string) {
  if (!current.read[id]) set({ ...current, read: { ...current.read, [id]: indianDate() } }, true);
}

export function markOpened(day: string) {
  if (!current.opened.includes(day)) set({ ...current, opened: [...current.opened, day] });
}

const toggled = (list: string[], item: string) =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

export function toggleTrack(track: string) {
  set({ ...current, skipped: toggled(current.skipped, track) });
}

export function toggleFinished(topic: string) {
  set({ ...current, finished: toggled(current.finished, topic) }, true);
}

export function toggleSaved(id: string, day: string, headline: string) {
  const saved = { ...current.saved };
  if (saved[id]) delete saved[id];
  else saved[id] = { day, headline };
  set({ ...current, saved });
}

export function answer(id: string, knew: boolean) {
  const practice = nextPractice(current.practice[id], knew, indianDate());
  set({ ...current, practice: { ...current.practice, [id]: practice } }, true);
}

export function exportProgress(): string {
  return JSON.stringify(current);
}

export function importProgress(text: string) {
  set(parseProgress(text));
}
