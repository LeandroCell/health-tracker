import { expect, test } from "vitest";
import { forecast } from "./ablauf";
import { burned } from "./kalorien";
import { daysOf, partsOf, programs, secondsOf } from "./programme";
import { durations, fitTo, nextSlot, parseDays, parseMinutes, sessionOf, usualDays, weekPlan, weekdayOf } from "./woche";

test("Wochentage aus dem Speicher werden geprüft und sortiert", () => {
  expect(parseDays([4, 0, 4])).toEqual([0, 4]);
  for (const wrong of [[], [7], [-1], [1.5], ["0"], "0", null]) expect(parseDays(wrong)).toBeNull();
  expect([parseMinutes(45), parseMinutes(44), parseMinutes("45")]).toEqual([45, null, null]);
});

test("der übliche Wochenplan bleibt jede Woche gleich", () => {
  expect(weekdayOf("2026-12-26")).toBe(5);
  for (const today of ["2026-12-21", "2026-12-27", "2026-12-28", "2027-03-30"]) expect(weekPlan(usualDays, today).map(({ day }) => day)).toEqual([0, 1, 2, 3]);
});

test.each([1, 2, 3, 4, 5, 6, 7])("%i Tage pro Woche: Über die Wochen kommt jeder Tag gleich oft dran", (length) => {
  const chosen = Array.from({ length }, (_, index) => index);
  const days = Array.from({ length: 4 }, (_, week) => weekPlan(chosen, new Date(Date.UTC(2026, 11, 21 + week * 7)).toISOString().slice(0, 10)).map(({ day }) => day)).flat();
  const kinds = new Set(days);
  expect([...kinds].sort()).toEqual(length <= 2 ? [4, 5] : [0, 1, 2, 3]);
  for (const kind of kinds) expect(days.filter((day) => day === kind).length).toBe(days.length / kinds.size);
  // Auch über den Wochenwechsel folgt nie zweimal dasselbe.
  days.forEach((day, index) => expect(day).not.toBe(days[index + 1]));
});

test("innerhalb der Woche ändert sich der Plan nicht, und das nächste Training wird gefunden", () => {
  const monday = weekPlan([0, 2, 5], "2026-12-21");
  expect(weekPlan([0, 2, 5], "2026-12-27")).toEqual(monday);
  expect(nextSlot(monday, "2026-12-22").weekday).toBe(2);
  expect(nextSlot(monday, "2026-12-26").weekday).toBe(5);
  expect(nextSlot(monday, "2026-12-27").weekday).toBe(0);
});

const cases = programs.flatMap((program) => daysOf(program).flatMap((day, index) => (["build", "lose"] as const).map((goal) => ({ program, index, goal, name: `${program.name}, ${day.name}, ${goal}` }))));
test.each(cases)("Dauer passt: $name", ({ program, index, goal }) => {
  const planned = sessionOf(program, index, goal, null);
  const main = (items: typeof planned) => partsOf(items).work.map(({ item }) => item.exercise);
  let before = 0;
  for (const minutes of durations) {
    const items = sessionOf(program, index, goal, minutes);
    const parts = partsOf(items);
    const real = secondsOf(items) / 60;
    expect(real, `${minutes} Min.`).toBeLessThanOrEqual(minutes + 2);
    expect(real, `${minutes} Min.`).toBeGreaterThan(minutes - 8);
    expect(real).toBeGreaterThanOrEqual(before);
    before = real;
    expect(parts.warmup.length && parts.stretch.length && parts.work.length >= 2).toBe(true);
    expect(parts.finish.length > 0).toBe(goal === "lose");
    // Gekürzt wird hinten, nie an den ersten Übungen.
    expect(main(items)).toEqual(main(planned).slice(0, parts.work.length));
    for (const { item } of parts.work) expect(item.sets >= 2 && item.sets <= 6).toBe(true);
  }
  expect(fitTo(planned, null)).toBe(planned);
});

test("die Vorhersage der Kalorien wächst mit der Dauer", () => {
  const kcal = durations.map((minutes) => burned(forecast(sessionOf(programs[0]!, 0, "build", minutes)), { weight: 80, height: 180, age: 30 }).total);
  expect(kcal).toEqual([...kcal].sort((a, b) => a - b));
  expect(kcal[0]).toBeGreaterThan(50);
  expect(kcal.at(-1)).toBeLessThan(800);
});
