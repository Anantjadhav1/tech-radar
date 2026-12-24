import type { Section, Story } from "./data";

export const SECTIONS: Record<Section, { name: string; short: string }> = {
  ai: { name: "AI and machine learning", short: "AI" },
  inventions: { name: "New technology and inventions", short: "Inventions" },
  developer: { name: "Developer updates", short: "Developer" },
  security: { name: "Cybersecurity", short: "Security" },
  business: { name: "Startups and industry", short: "Startups" },
};
export const SECTION_IDS = Object.keys(SECTIONS) as Section[];

export const SUPPORT: Record<Story["support"], string> = {
  official: "Official announcement",
  multiple: "Several sources",
  single: "Single source",
};

const INDIA = "Asia/Kolkata";

const format = (options: Intl.DateTimeFormatOptions, zone = INDIA) => {
  const formatter = new Intl.DateTimeFormat("en-IN", { ...options, timeZone: zone });
  return (moment: string) => formatter.format(new Date(moment));
};

/** For exact moments. Always shown in Indian time. */
export const shortDate = format({ day: "numeric", month: "short" });
export const time = format({ hour: "numeric", minute: "2-digit" });
/** For plain dates such as 2026-12-24, which belong to no time zone. */
export const longDay = format({ weekday: "long", day: "numeric", month: "long" }, "UTC");
export const plainDay = format({ day: "numeric", month: "short", year: "numeric" }, "UTC");

/** The date in India as 2026-12-24. */
export function indianDate(moment = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: INDIA }).format(moment);
}

export function ago(moment: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(moment)) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

/** The first whole sentences that fit, or one long sentence cut between words. */
export function shorten(text: string, most = 190): string {
  let short = "";
  for (const { segment } of new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)) {
    if (short && (short + segment).trimEnd().length > most) break;
    short += segment;
  }
  short = short.trim();
  if (short.length <= most) return short;
  return `${short.slice(0, short.lastIndexOf(" ", most)).replace(/[,;:.]$/, "")}…`;
}
