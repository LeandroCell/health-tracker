import { expect, test } from "vitest";
import { type StoredValue, choose, valuesFrom } from "./werte";

const row = (metric: string, source: string, value: number, day = "2026-12-25"): StoredValue => ({ day, metric, source, value });

test("von Hand gilt vor der Uhr, egal in welcher Reihenfolge", () => {
  const rows = [row("sleep_minutes", "apple", 400), row("sleep_minutes", "manual", 450), row("sleep_minutes", "garmin", 420)];
  for (const list of [rows, rows.toReversed()]) expect(valuesFrom(list).sleep).toEqual([{ day: "2026-12-25", value: 450 }]);
});

test("ohne Handwert gilt die Uhr, und jeder Tag wählt für sich", () => {
  const rows = [row("resting_hr", "apple", 54), row("resting_hr", "manual", 60, "2026-12-24"), row("resting_hr", "apple", 55, "2026-12-24")];
  expect(valuesFrom(rows).pulse).toEqual([{ day: "2026-12-25", value: 54 }, { day: "2026-12-24", value: 60 }]);
});

test("HRV von Apple und Garmin werden nie vermischt, es gilt die Uhr mit dem neuesten Wert", () => {
  const rows = [row("hrv_garmin", "garmin", 40), row("hrv_sdnn", "apple", 62, "2026-12-24"), row("hrv_garmin", "garmin", 42, "2026-12-23")];
  expect(valuesFrom(rows).hrv).toEqual([{ day: "2026-12-25", value: 40 }, { day: "2026-12-23", value: 42 }]);
  expect(valuesFrom(rows.slice(1, 2)).hrv).toEqual([{ day: "2026-12-24", value: 62 }]);
});

test("ohne Zeilen bleibt alles leer", () => {
  expect(valuesFrom([])).toEqual({ sleep: [], pulse: [], hrv: [], steps: [] });
});

test("die Auswahl nennt auf Wunsch auch die Quelle", () => {
  expect(choose([row("steps", "garmin", 100), row("steps", "manual", 200)], "steps")).toEqual([row("steps", "manual", 200)]);
});
