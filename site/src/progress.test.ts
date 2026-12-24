import { expect, test } from "vitest";
import { ago, indianDate } from "./format";
import { dueQuestions, missedEditions, nextPractice, parseProgress, streak } from "./progress";

const TODAY = "2026-12-31";

test("each correct answer moves the next revision further away", () => {
  const first = nextPractice(undefined, true, TODAY);
  expect(first.due).toBe("2027-01-03");
  expect(nextPractice(first, true, TODAY).due).toBe("2027-01-07");
  expect(nextPractice({ step: 4, due: TODAY }, true, TODAY).step).toBe(4);
});

test("a question you did not know comes back tomorrow", () => {
  expect(nextPractice({ step: 3, due: TODAY }, false, TODAY)).toEqual({ step: 0, due: "2027-01-01" });
});

test("questions are due on their day or later, oldest first", () => {
  const practice = {
    later: { step: 1, due: "2027-01-01" },
    today: { step: 1, due: TODAY },
    late: { step: 1, due: "2026-12-20" },
  };
  expect(dueQuestions(practice, TODAY)).toEqual(["late", "today"]);
});

test("a streak survives until the end of the next day", () => {
  expect(streak(["2026-12-29", "2026-12-30"], TODAY)).toBe(2);
  expect(streak(["2026-12-29", "2026-12-30", TODAY], TODAY)).toBe(3);
  expect(streak(["2026-12-28", "2026-12-29"], TODAY)).toBe(0);
});

test("missed editions start after your first visit and go back one week", () => {
  const editions = ["2026-12-31", "2026-12-30", "2026-12-29", "2026-12-28", "2026-12-20"];
  expect(missedEditions(editions, [], TODAY)).toEqual([]);
  expect(missedEditions(editions, ["2026-12-28", "2026-12-30"], TODAY)).toEqual(["2026-12-29"]);
  expect(missedEditions(editions, ["2026-12-01"], TODAY)).toEqual(editions.slice(1, 4));
});

test("a damaged copy cannot break the page", () => {
  expect(parseProgress('{"read": 5, "activeDays": "x"}')).toEqual({
    read: {},
    saved: {},
    practice: {},
    activeDays: [],
    opened: [],
    skipped: [],
    finished: [],
  });
  expect(() => parseProgress("null")).toThrow();
});

test("dates follow India, not the reader's computer", () => {
  expect(indianDate(new Date("2026-12-24T18:29:00Z"))).toBe("2026-12-24");
  expect(indianDate(new Date("2026-12-24T18:30:00Z"))).toBe("2026-12-25");
  expect(ago("2026-12-24T10:00:00Z", Date.parse("2026-12-24T12:00:00Z"))).toBe("2 hours ago");
});
