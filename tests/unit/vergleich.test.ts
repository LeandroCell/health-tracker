import { expect, test } from "vitest";
import { compare, period } from "../../freigaben/vergleich";

// Erfundene Werte.
const row = (metric: string, day: string, value: number, source = "apple") => ({ metric, day, value, source });
const DAY1 = "2026-01-14";
const DAY2 = "2026-01-15";

test("verglichen wird der Schnitt derselben Tage, ein Tag ohne Gegenstück zählt nicht", () => {
  const mine = [row("steps", DAY1, 4000), row("steps", DAY2, 6000), row("steps", "2026-01-13", 90_000)];
  const theirs = [row("steps", DAY1, 7000), row("steps", DAY2, 8000), row("steps", "2026-01-12", 1)];
  expect(compare(["steps"], mine, theirs)).toEqual([{ metric: "steps", days: 2, mine: 5000, theirs: 7500 }]);
});

test("nur was beide freigegeben haben", () => {
  const rows = [row("steps", DAY1, 5000), row("resting_hr", DAY1, 55)];
  expect(compare(["steps"], rows, rows).map(({ metric }) => metric)).toEqual(["steps"]);
  expect(compare(["steps", "resting_hr"], rows, [row("steps", DAY1, 1)]).map(({ metric }) => metric)).toEqual(["steps"]);
  expect(compare([], rows, rows)).toEqual([]);
});

test("beide freigegeben, aber kein gemeinsamer Tag: Das ist zu sehen, ohne Zahl", () => {
  expect(compare(["steps"], [row("steps", DAY1, 1)], [row("steps", DAY2, 1)])).toEqual([{ metric: "steps", days: 0, mine: null, theirs: null }]);
});

test("je Tag zählt eine Quelle, wie auf den anderen Seiten", () => {
  const mine = [row("steps", DAY1, 9000, "garmin"), row("steps", DAY1, 5000, "manual")];
  expect(compare(["steps"], mine, [row("steps", DAY1, 1)])).toMatchObject([{ mine: 5000 }]);
});

test("der Zeitraum umfasst genau 30 Tage und endet heute, auch über den Monatswechsel", () => {
  expect(period("2026-01-30")).toEqual({ from: "2026-01-01", to: "2026-01-30" });
  expect(period("2026-03-01")).toEqual({ from: "2026-01-31", to: "2026-03-01" });
});
