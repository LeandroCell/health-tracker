import { describe, expect, test } from "vitest";
import { shiftDay } from "../heute/rechnen";
import { progress, weekStart } from "./rechnen";

// Ein Donnerstag. Die Woche begann am 12. Januar. Alle Haken sind erfunden.
const TODAY = "2026-01-15";
/** So viele Tage in Folge, der letzte ist `last`. */
const run = (count: number, last = TODAY) => Array.from({ length: count }, (_, index) => shiftDay(last, -index));
/** Haken ab Montag, je Woche so viele wie genannt, die letzte Zahl ist die laufende Woche. */
const weeks = (...counts: number[]) => counts.flatMap((count, index) => Array.from({ length: count }, (_, day) => shiftDay("2026-01-12", (index - counts.length + 1) * 7 + day)));
const daily = (days: string[], today = TODAY) => progress({ goal: 7, days }, today);
const weekly = (days: string[], today = TODAY) => progress({ goal: 3, days }, today);
const reached = ({ milestones }: ReturnType<typeof progress>) => milestones.filter((stone) => stone.reached).map(({ at }) => at);

test("die Woche beginnt am Montag, auch über Jahr und Zeitumstellung hinweg", () => {
  expect(["2026-01-12", "2026-01-18", "2026-01-19", "2027-01-01", "2026-03-29", "2026-10-25"].map(weekStart))
    .toEqual(["2026-01-12", "2026-01-12", "2026-01-19", "2026-12-28", "2026-03-23", "2026-10-19"]);
});

test("ohne Haken steht alles auf null", () => {
  expect(daily([])).toEqual({ unit: "day", week: 0, streak: 0, best: 0, milestones: [7, 30, 100, 365].map((at) => ({ at, reached: false })), next: { at: 7, missing: 7 } });
  expect(weekly([])).toMatchObject({ unit: "week", streak: 0, best: 0, next: { at: 4, missing: 4 } });
});

describe("täglich", () => {
  test("ein offener Tag heute reißt die Serie nicht", () => {
    expect(daily(run(3, "2026-01-14"))).toMatchObject({ streak: 3, best: 3, week: 3 });
    expect(daily(run(4))).toMatchObject({ streak: 4, week: 4 });
  });

  test("fehlt gestern, beginnt eine neue Serie, die längste bleibt", () => {
    expect(daily(run(5, "2026-01-13"))).toMatchObject({ streak: 0, best: 5 });
    expect(daily([...run(5, "2026-01-13"), TODAY])).toMatchObject({ streak: 1, best: 5 });
  });

  test.each(["2026-03-31", "2026-10-27", "2027-01-02", "2028-03-01"])("die Serie reißt nicht am %s", (today) => {
    expect(daily(run(10, today), today).streak).toBe(10);
  });
});

describe("Wochenziel", () => {
  test("eine offene Woche reißt die Serie nicht, eine geschaffte zählt sofort", () => {
    expect(weekly(weeks(3, 3, 1))).toMatchObject({ streak: 2, best: 2, week: 1 });
    expect(weekly(weeks(3, 3, 3))).toMatchObject({ streak: 3, best: 3, week: 3 });
  });

  test("eine verpasste Woche beendet sie, auch eine ganz ohne Haken", () => {
    expect(weekly(weeks(3, 3, 2, 1))).toMatchObject({ streak: 0, best: 2 });
    expect(weekly(weeks(3, 3, 0, 3))).toMatchObject({ streak: 1, best: 2 });
  });

  test("mehr als das Ziel zählt als eine Woche", () => {
    expect(weekly(weeks(7, 0))).toMatchObject({ streak: 1, best: 1 });
  });

  test("Sonntag und Montag gehören zu verschiedenen Wochen", () => {
    expect(progress({ goal: 1, days: ["2026-01-11", "2026-01-12"] }, TODAY)).toMatchObject({ streak: 2, week: 1 });
    expect(progress({ goal: 2, days: ["2026-01-11", "2026-01-12"] }, TODAY)).toMatchObject({ streak: 0, best: 0 });
  });

  test("die Serie läuft über den Jahreswechsel", () => {
    expect(weekly(weeks(3, 3, 3, 3, 0)).streak).toBe(4);
  });

  test("ein anderes Ziel gilt auch für vergangene Wochen", () => {
    const days = weeks(3, 3, 3, 0);
    expect(progress({ goal: 4, days }, TODAY)).toMatchObject({ streak: 0, best: 0 });
    expect(progress({ goal: 2, days }, TODAY)).toMatchObject({ streak: 3 });
  });
});

describe("Meilensteine", () => {
  test("genau an der Grenze", () => {
    expect(reached(daily(run(6)))).toEqual([]);
    expect(reached(daily(run(7)))).toEqual([7]);
    expect(daily(run(7)).next).toEqual({ at: 30, missing: 23 });
    expect(reached(weekly(weeks(3, 3, 3, 3)))).toEqual([4]);
  });

  test("nach einer Pause bleibt Erreichtes, das nächste Ziel richtet sich nach der laufenden Serie", () => {
    const after = daily(run(8, "2026-01-10"));
    expect(reached(after)).toEqual([7]);
    expect(after.next).toEqual({ at: 7, missing: 7 });
  });

  test("nach dem letzten kommt keiner mehr", () => {
    const year = daily(run(365));
    expect(reached(year)).toEqual([7, 30, 100, 365]);
    expect(year.next).toBeUndefined();
  });
});

test("Tage in der Zukunft und doppelte Tage werden übergangen, die Reihenfolge ist egal", () => {
  expect(daily(["2026-01-14", TODAY, TODAY, "2026-01-16", "2026-01-13"])).toMatchObject({ streak: 3, best: 3, week: 3 });
});
