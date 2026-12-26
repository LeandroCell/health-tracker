import { describe, expect, test } from "vitest";
import { type StoredSegment, phaseNights, typicalTimes } from "./phasen";

const ZONE = "Europe/Berlin";
const row = (start: string, end: string, phase: StoredSegment["phase"], source = "apple", time_zone = ZONE): StoredSegment =>
  ({ start_at: new Date(start).toISOString(), end_at: new Date(end).toISOString(), phase, source, time_zone });
const night = [
  row("2026-01-15T23:20+01:00", "2026-01-16T00:20+01:00", "core"),
  row("2026-01-16T00:20+01:00", "2026-01-16T01:10+01:00", "deep"),
  row("2026-01-16T01:10+01:00", "2026-01-16T01:20+01:00", "awake"),
  row("2026-01-16T01:20+01:00", "2026-01-16T02:00+01:00", "rem"),
];
const only = (rows: StoredSegment[]) => {
  const all = [...phaseNights(rows).values()];
  expect(all).toHaveLength(1);
  return all[0]!;
};

describe("eine Nacht aus Phasen", () => {
  test("Zeiten, Schritte und Dauer je Phase", () => {
    expect(only(night)).toEqual({
      day: "2026-01-16", asleep: "23:20", awake: "2:00", woke: Date.parse("2026-01-16T01:00:00Z"), bed: 320, rise: 480, length: 160, besides: 0,
      minutes: { deep: 50, rem: 40, core: 60, unspecified: 0, awake: 10 },
      steps: [
        { phase: "core", from: 0, to: 60, start: "23:20", end: "0:20" },
        { phase: "deep", from: 60, to: 110, start: "0:20", end: "1:10" },
        { phase: "awake", from: 110, to: 120, start: "1:10", end: "1:20" },
        { phase: "rem", from: 120, to: 160, start: "1:20", end: "2:00" },
      ],
    });
  });

  test("die Reihenfolge der Zeilen ist egal, gleiche Nachbarn werden eine Phase", () => {
    const split = [row("2026-01-15T23:20+01:00", "2026-01-15T23:50+01:00", "core"), row("2026-01-15T23:50+01:00", "2026-01-16T00:20+01:00", "core"), ...night.slice(1)];
    expect(only(split.toReversed())).toEqual(only(night));
  });

  test("Überschneidungen zählen einmal, die genauere Angabe gilt, wach nur, wo nichts schläft", () => {
    const { minutes, steps } = only([...night, row("2026-01-15T23:20+01:00", "2026-01-16T02:00+01:00", "unspecified")]);
    expect(minutes).toEqual({ deep: 50, rem: 40, core: 60, unspecified: 10, awake: 0 });
    expect(steps.map(({ phase }) => phase)).toEqual(["core", "deep", "unspecified", "rem"]);
  });

  test("wach vor dem Einschlafen und nach dem Aufwachen gehört nicht dazu", () => {
    const { asleep, awake, minutes } = only([row("2026-01-15T22:50+01:00", "2026-01-15T23:20+01:00", "awake"), ...night, row("2026-01-16T02:00+01:00", "2026-01-16T02:30+01:00", "awake")]);
    expect([asleep, awake, minutes.awake]).toEqual(["23:20", "2:00", 10]);
  });

  test("der Mittagsschlaf verlängert die Nacht nicht, steht aber dabei", () => {
    const { awake, besides, length } = only([...night, row("2026-01-16T14:00+01:00", "2026-01-16T14:45+01:00", "core")]);
    expect([awake, besides, length]).toEqual(["2:00", 45, 160]);
  });

  test("eine kurze Lücke bleibt eine Lücke und teilt die Nacht nicht", () => {
    const { steps, length } = only([night[0]!, row("2026-01-16T01:20+01:00", "2026-01-16T02:00+01:00", "rem")]);
    expect(steps.map(({ from, to }) => [from, to])).toEqual([[0, 60], [120, 160]]);
    expect(length).toBe(160);
  });

  test("die gerundeten Phasen ergeben zusammen genau die gerundete Schlafdauer", () => {
    const at = (seconds: number) => new Date(Date.parse("2026-01-16T00:00+01:00") + seconds * 1000).toISOString();
    const { minutes } = only([row(at(0), at(630), "core"), row(at(630), at(1260), "deep"), row(at(1260), at(1890), "rem")]);
    expect(minutes.core + minutes.deep + minutes.rem).toBe(32); // 31,5 Minuten
  });

  test("nur wach ist keine Nacht, und ohne Zeilen gibt es keine", () => {
    expect(phaseNights([night[2]!]).size).toBe(0);
    expect(phaseNights([]).size).toBe(0);
  });

  test("von zwei Quellen gilt eine, in derselben Reihenfolge wie überall", () => {
    const garmin = row("2026-01-15T22:00+01:00", "2026-01-16T06:00+01:00", "deep", "garmin");
    expect(only([garmin, ...night])).toEqual(only(night));
  });

  test("jede Nacht zählt zum Tag des Aufwachens am Ort", () => {
    const rows = [...night, row("2026-01-16T18:00+01:00", "2026-01-16T19:00+01:00", "core"), row("2026-01-19T04:00Z", "2026-01-19T10:00Z", "core", "apple", "America/New_York")];
    expect([...phaseNights(rows)].map(([day, { asleep }]) => [day, asleep])).toEqual([["2026-01-16", "23:20"], ["2026-01-17", "18:00"], ["2026-01-19", "23:00"]]);
  });

  test.each([["2026-03-28T23:00+01:00", "2026-03-29T07:00+02:00", 420], ["2026-10-24T23:00+02:00", "2026-10-25T07:00+01:00", 540]])("Zeitumstellung ab %s: Uhrzeiten am Ort, wirkliche Dauer", (start, end, minutes) => {
    const { asleep, awake, length, bed, rise } = only([row(start, end, "core")]);
    expect({ asleep, awake, length, bed, rise }).toEqual({ asleep: "23:00", awake: "7:00", length: minutes, bed: 300, rise: 780 });
  });
});

describe("übliche Schlafzeiten", () => {
  /** Eine Nacht, die `late` Minuten nach 23 Uhr beginnt. */
  const from = (day: number, late: number) => {
    const start = Date.parse(`2026-01-${String(day - 1).padStart(2, "0")}T23:00+01:00`) + late * 60_000;
    return row(new Date(start).toISOString(), new Date(start + 8 * 3_600_000).toISOString(), "core");
  };
  const list = (count: number, late: (index: number) => number) => [...phaseNights(Array.from({ length: count }, (_, index) => from(index + 2, late(index)))).values()];

  test("ab 14 Nächten die mittlere Hälfte, auch über Mitternacht", () => {
    expect(typicalTimes(list(13, () => 0))).toBeNull();
    expect(typicalTimes(list(14, () => 0))).toEqual({ low: "23:00", high: "23:00", nights: 14, from: 300, to: 300 });
    expect(typicalTimes(list(21, (index) => index * 6))).toEqual({ low: "23:30", high: "0:30", nights: 21, from: 330, to: 390 });
  });
});
