import { describe, expect, test } from "vitest";
import { type DayValue, shiftDay } from "../heute/rechnen";
import { beats, hrvCharts, latest, newerHrv } from "./rechnen";

const TODAY = "2026-12-26";
const YESTERDAY = "2026-12-25";

/** Werte an aufeinanderfolgenden Tagen, der letzte steht am Tag `last`. */
const run = (values: (number | null)[], last = YESTERDAY): DayValue[] =>
  values.flatMap((value, index) => (value === null ? [] : [{ day: shiftDay(last, index - values.length + 1), value }]));
const same = (count: number, value = 54) => Array<number>(count).fill(value);

describe("der neueste Tag", () => {
  test("ohne Werte gibt es nichts", () => {
    expect(latest("pulse", [], TODAY)).toBeNull();
  });

  test("nimmt den neuesten Tag bis heute, mit Vergleich ab 14 Tagen", () => {
    const shown = latest("pulse", run([...same(14), 58]), TODAY)!;
    expect(shown).toMatchObject({ day: YESTERDAY, value: 58, usual: { average: 54 } });
    expect(shown.history.at(-1)).toBe(54);
  });

  test("solange es zu wenige Tage sind, fehlt der Schnitt", () => {
    expect(latest("hrv", run([40, 45, 50]), TODAY)).toMatchObject({ day: YESTERDAY, value: 50, usual: null });
  });

  test("Werte in der Zukunft zählen nicht", () => {
    const list = [...run([50, 52]), { day: "2026-12-28", value: 90 }];
    expect(latest("pulse", list, TODAY)).toMatchObject({ day: YESTERDAY, value: 52 });
    expect(latest("pulse", [{ day: "2026-12-27", value: 90 }], TODAY)).toBeNull();
  });

  test("ein alter Wert bleibt der gezeigte Tag", () => {
    expect(latest("pulse", run([50], "2026-01-15"), TODAY)).toMatchObject({ day: "2026-01-15", value: 50 });
  });
});

describe("die Schläge in zehn Sekunden", () => {
  test("bei 60 pro Minute jede Sekunde einer, ab null", () => {
    expect(beats(60, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test("der Abstand ist 60 durch den Puls, alle liegen vor dem Ende", () => {
    const at = beats(54, 10);
    expect(at).toHaveLength(9);
    expect(at[1]).toBeCloseTo(60 / 54);
    expect(at.at(-1)!).toBeLessThan(10);
  });

  test("ein Schlag genau am Ende gehört nicht mehr dazu", () => {
    expect(beats(90, 10)).toHaveLength(15);
    expect(beats(48, 10)).toHaveLength(8);
  });
});

describe("Apple und Garmin bei der HRV", () => {
  const apple = run([60, 62], "2026-12-24");
  const garmin = run([40, 42], YESTERDAY);

  test("die Übersicht nimmt die Messart mit dem neuesten Tag und mischt nie", () => {
    expect(newerHrv(apple, garmin)).toEqual({ kind: "garmin", days: garmin });
    expect(newerHrv(run([60], TODAY), garmin)).toEqual({ kind: "apple", days: run([60], TODAY) });
  });

  test("bei Gleichstand und ganz ohne Werte gilt Apple", () => {
    expect(newerHrv(run([60]), garmin).kind).toBe("apple");
    expect(newerHrv([], [])).toEqual({ kind: "apple", days: [] });
    expect(newerHrv([], garmin).kind).toBe("garmin");
  });

  test("der Verlauf zeigt beide Messarten getrennt, wenn der Zeitraum beide hat", () => {
    expect(hrvCharts(apple, garmin)).toEqual([{ title: "HRV, Apple", days: apple }, { title: "HRV, Garmin", days: garmin }]);
  });

  test("sonst ein Diagramm „HRV“", () => {
    expect(hrvCharts(apple, [])).toEqual([{ title: "HRV", days: apple }]);
    expect(hrvCharts([], garmin)).toEqual([{ title: "HRV", days: garmin }]);
    expect(hrvCharts([], [])).toEqual([{ title: "HRV", days: [] }]);
  });
});
