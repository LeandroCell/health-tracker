import { describe, expect, test } from "vitest";
import { QUANTITIES } from "../shortcuts/health-werte.mjs";
import type { Sample } from "./messungen";
import { type HealthMetric, healthMetrics, hoursOf } from "./messwerte";

// Erfundene Messungen, nur für diese Tests.
const metric = (name: string) => healthMetrics.find((item) => item.metric === name) as HealthMetric;
const at = (start: string, value: string, unit: string, { end = start, source = "Apple Watch von Test" } = {}): Sample => ({
  start: `2026-01-15T${start}:00+01:00`, end: `2026-01-15T${end}:00+01:00`, value, unit, source,
});
const hours = (name: string, samples: Sample[], day = "2026-01-15") => hoursOf(metric(name), { type: "", day, timeZone: "Europe/Berlin", samples });
const total = (name: string, value: string, unit: string) => hours(name, [at("08:00", value, unit)]).hours[0]?.total;

test("jeden Messwert kennt auch der Kurzbefehl, Namen und Einheiten passen zur Tabelle", () => {
  for (const { metric: name, type, unit } of healthMetrics) {
    expect(QUANTITIES).toContain(type);
    expect(name).toMatch(/^[a-z][a-z0-9_]{0,59}$/);
    expect(unit.length).toBeLessThanOrEqual(20);
  }
  expect(new Set(healthMetrics.map((item) => item.metric)).size).toBe(healthMetrics.length);
});

test("fasst Messungen je Stunde zusammen", () => {
  expect(hours("heart_rate", [at("07:59", "55", "count/min"), at("07:10", "65", "count/min"), at("08:00", "150", "count/min")])).toEqual({
    hours: [{ hour: 7, samples: 2, total: 120, minimum: 55, maximum: 65 }, { hour: 8, samples: 1, total: 150, minimum: 150, maximum: 150 }],
    unknownUnits: [], unreadable: 0,
  });
});

test("Summen: Die Uhr zählt, das iPhone füllt nur Lücken", () => {
  const phone = { source: "iPhone von Test" };
  expect(hours("distance_km", [
    at("08:00", "1", "km", { end: "08:10" }),
    at("08:05", "0,9", "km", { end: "08:15", ...phone }),
    at("08:30", "0,25", "km", { end: "08:40", ...phone }),
  ]).hours).toEqual([{ hour: 8, samples: 2, total: 1.25, minimum: 0.25, maximum: 1 }]);
});

test("beim Puls zählt jede Messung, auch gleichzeitige", () => {
  expect(hours("heart_rate", [at("08:00", "60", "count/min"), at("08:00", "70", "count/min", { source: "Brustgurt" })]).hours[0]!.samples).toBe(2);
});

test("doppelt geschickte Messungen zählen einmal", () => {
  expect(hours("active_kcal", [at("08:00", "12", "kcal"), at("08:00", "12", "kcal")]).hours[0]).toMatchObject({ samples: 1, total: 12 });
});

describe("Zahlen und Einheiten", () => {
  test.each([
    ["active_kcal", "12,5", "kcal", 12.5], ["active_kcal", "12.5", "Cal", 12.5], ["active_kcal", "41,84", "kJ", 10], ["active_kcal", "41840", "J", 10], ["active_kcal", "1.234,5", "kcal", 1234.5],
    ["active_kcal", "1,234.5", "kcal", 1234.5], ["active_kcal", "12500", "cal", 12.5],
    ["active_kcal", "1\u202f234,5", "kcal", 1234.5], ["active_kcal", "5,2E-05", "kcal", 0.000052], ["heart_rate", "61 count/min", "count/min", 61],
    ["distance_km", "1500", "m", 1.5], ["distance_km", "1", "mi", 1.609344],
    ["exercise_minutes", "90", "s", 1.5], ["exercise_minutes", "0,5", "hr", 30],
    ["heart_rate", "61", "Schläge/min", 61], ["heart_rate", "61", "BPM", 61], ["heart_rate", "1", "count/s", 60],
    ["oxygen_saturation", "0,97", "%", 97], ["oxygen_saturation", "97", "%", 97], ["oxygen_saturation", "1", "%", 100],
    ["wrist_temperature", "36,1", "°C", 36.1], ["wrist_temperature", "97,7", "°F", 36.5], ["wrist_temperature", "36.1", "degC", 36.1],
    ["vo2max", "45,2", "ml/(kg·min)", 45.2], ["vo2max", "45.2", "mL/min·kg", 45.2], ["vo2max", "45.2", "ml/kg/min", 45.2],
    ["flights_climbed", "3", "count", 3],
  ])("%s: %s %s", (name, value, unit, expected) => expect(total(name, value, unit)).toBeCloseTo(expected, 6));

  test.each([
    ["heart_rate", "0", "count/min"], ["heart_rate", "900", "count/min"], ["active_kcal", "0", "kcal"], ["active_kcal", "-5", "kcal"], ["oxygen_saturation", "0,2", "%"],
  ])("unmöglich, zählt nicht: %s %s %s", (name, value, unit) => expect(hours(name, [at("08:00", value, unit)])).toEqual({ hours: [], unknownUnits: [], unreadable: 0 }));

  test.each(["", "Kern", "1.2.3", "12:30", "0x10"])("unlesbar wird gemeldet und nicht übergangen: „%s“", (value) => {
    expect(hours("heart_rate", [at("08:00", value, "count/min"), at("09:00", "60", "count/min")])).toMatchObject({ unreadable: 1 });
  });

  test("eine unbekannte Einheit wird gemeldet und nicht geraten", () => {
    expect(hours("distance_km", [at("08:00", "1", "Meilen"), at("08:00", "1", "Meilen"), at("09:00", "2", "km")])).toMatchObject({ unknownUnits: ["Meilen"], unreadable: 0 });
  });
});

describe("Tage", () => {
  const pulse = (start: string): Sample => ({ start, end: start, value: "60", unit: "count/min", source: "Uhr" });
  test("nur Messungen des verlangten Tages zählen, gerechnet am Ort", () => {
    expect(hours("heart_rate", [pulse("2026-01-14T22:59:59Z"), pulse("2026-01-14T23:00:00Z"), pulse("2026-01-15T22:59:59Z"), pulse("2026-01-15T23:00:00Z")]).hours.map(({ hour }) => hour)).toEqual([0, 23]);
  });
  test("Tag mit 23 Stunden: Stunde 2 gibt es nicht", () => {
    expect(hours("heart_rate", [pulse("2026-03-29T00:30:00Z"), pulse("2026-03-29T01:30:00Z")], "2026-03-29").hours.map(({ hour }) => hour)).toEqual([1, 3]);
  });
  test("Tag mit 25 Stunden: die doppelte Stunde steht in einer Zeile", () => {
    expect(hours("heart_rate", [pulse("2026-10-25T00:30:00Z"), pulse("2026-10-25T01:30:00Z")], "2026-10-25").hours).toMatchObject([{ hour: 2, samples: 2 }]);
  });
});
