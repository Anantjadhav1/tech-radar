import { expect, test } from "vitest";
import { shorten } from "./format";
import { parseProgress } from "./progress";

test("damaged parts are repaired, and older data is kept", () => {
  expect(parseProgress('{"read": 5, "saved": null, "practice": {"dsa-1": {"step": 1}}}')).toEqual({
    read: {},
    saved: {},
    opened: [],
    practice: { "dsa-1": { step: 1 } },
  });
  expect(parseProgress("null")).toEqual({ read: {}, saved: {}, opened: [] });
});

test("a summary ends after a whole sentence", () => {
  const text = "Version 3.5 is out. It is twice as fast. Nobody knows why it took so long to arrive.";
  expect(shorten(text, 45)).toBe("Version 3.5 is out. It is twice as fast.");
  expect(shorten(text, 200)).toBe(text);
});

test("one very long sentence is cut between words", () => {
  expect(shorten("Engineers built a remarkably small radio for satellites", 30)).toBe(
    "Engineers built a remarkably…",
  );
  expect(shorten("", 30)).toBe("");
});
