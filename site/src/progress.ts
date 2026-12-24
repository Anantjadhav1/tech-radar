// What you have read and saved. It stays in this browser and is never sent anywhere,
// so friends who open the same website each have their own.
import { useSyncExternalStore } from "react";
import { indianDate } from "./format";

export interface Progress {
  // Story id and the day you read it.
  read: Record<string, string>;
  saved: Record<string, { day: string; headline: string; section?: string }>;
  // Dates of the daily editions you have opened.
  opened: string[];
}

const KEY = "tech-radar";
const EMPTY: Progress = { read: {}, saved: {}, opened: [] };

export function parseProgress(text: string): Progress {
  const isObject = (value: unknown): boolean => typeof value === "object" && value !== null;
  const raw = JSON.parse(text);
  if (!isObject(raw)) return EMPTY;
  return {
    // Anything an earlier version of the website stored is kept.
    ...raw,
    read: isObject(raw.read) ? raw.read : {},
    saved: isObject(raw.saved) ? raw.saved : {},
    opened: Array.isArray(raw.opened) ? raw.opened : [],
  };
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

function set(next: Progress) {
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
  if (!current.read[id]) set({ ...current, read: { ...current.read, [id]: indianDate() } });
}

export function markOpened(day: string) {
  if (!current.opened.includes(day)) set({ ...current, opened: [...current.opened, day] });
}

export function toggleSaved(id: string, day: string, headline: string, section: string) {
  const saved = { ...current.saved };
  if (saved[id]) delete saved[id];
  else saved[id] = { day, headline, section };
  set({ ...current, saved });
}
