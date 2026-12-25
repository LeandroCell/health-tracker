import { expect, test } from "vitest";
import { progress } from "./rechnen";
import { center, dayName, goalText, lastDays, status, unitText } from "./texte";

const TODAY = "2026-01-15"; // Donnerstag
const of = (goal: number, days: string[]) => ({ goal, days, progress: progress({ goal, days }, TODAY) });
const middle = (goal: number, days: string[]) => { const { progress: state } = of(goal, days); return center(goal, state); };
const say = (goal: number, days: string[]) => { const { progress: state } = of(goal, days); return status(goal, state, days.includes(TODAY)); };

test("in der Mitte steht die Serie", () => {
  expect(middle(7, ["2026-01-13", "2026-01-14"])).toEqual({ number: 2, text: "Tage in\u00a0Folge" });
  expect(middle(7, [TODAY])).toEqual({ number: 1, text: "Tag in\u00a0Folge" });
  expect(middle(1, ["2026-01-05"])).toEqual({ number: 1, text: "Woche in\u00a0Folge" });
});

test("ohne Serie steht dort der Stand der Woche, sonst eine Einladung, nie eine Null", () => {
  expect(middle(3, ["2026-01-12", "2026-01-13"])).toEqual({ number: 2, text: "von 3" });
  expect(middle(3, [])).toEqual({ text: "Abhaken" });
  expect(middle(7, ["2026-01-02"])).toEqual({ text: "Neue Serie" });
});

test("der Satz darunter sagt, was heute und diese Woche ist", () => {
  expect(say(7, [])).toBe("Heute ist noch offen.");
  expect(say(7, [TODAY])).toBe("Heute ist erledigt.");
  expect(say(3, ["2026-01-12"])).toBe("1 von 3 diese Woche. Heute ist noch offen.");
  expect(say(3, ["2026-01-12", TODAY])).toBe("2 von 3 diese Woche. Heute ist erledigt.");
  expect(say(2, ["2026-01-12", TODAY])).toBe("Wochenziel erreicht, 2 von 2.");
  expect(say(1, ["2026-01-12", TODAY])).toBe("Wochenziel erreicht, 2 von 1.");
});

test("Einzahl und Mehrzahl", () => {
  expect([1, 3, 7].map(goalText)).toEqual(["1-mal pro Woche", "3-mal pro Woche", "Jeden Tag"]);
  expect([unitText("day", 1), unitText("day", 7), unitText("week", 1), unitText("week", 4)]).toEqual(["1 Tag", "7 Tage", "1 Woche", "4 Wochen"]);
});

test("die letzten sieben Tage enden heute, auch über die Zeitumstellung", () => {
  expect(lastDays("2026-03-31")).toEqual(["2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29", "2026-03-30", "2026-03-31"]);
  expect(dayName("2026-01-12", TODAY)).toEqual({ short: "Mo", long: "Montag, 12. Januar" });
  expect(dayName(TODAY, TODAY)).toEqual({ short: "Heute", long: "heute, 15. Januar" });
});
