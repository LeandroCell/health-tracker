import { describe, expect, test } from "vitest";
import { type DiaryRow, clockText, diaryOf, diaryRows, isNight, momentOf } from "./bericht";

const at = (iso: string) => momentOf(new Date(iso), "Europe/Berlin");
const row = (occurred_at: string, values: Partial<DiaryRow> = {}): DiaryRow =>
  ({ occurred_at, time_zone: "Europe/Berlin", mood: null, energy: null, stress: null, caffeine_mg: null, alcohol_drinks: null, breathing_minutes: null, meditation_minutes: null, ...values });

describe("momentOf", () => {
  test("Grenzen am Morgen, am Mittag und am Abend", () => {
    expect(at("2026-01-15T02:59:00Z")).toEqual({ part: "evening", day: "2026-01-14", now: 1679 });
    expect(at("2026-01-15T03:00:00Z")).toEqual({ part: "morning", day: "2026-01-15", now: 240 });
    expect(at("2026-01-15T10:59:00Z").part).toBe("morning");
    expect(at("2026-01-15T11:00:00Z")).toEqual({ part: null, day: "2026-01-15", now: 720 });
    expect(at("2026-01-15T16:59:00Z").part).toBeNull();
    expect(at("2026-01-15T17:00:00Z")).toEqual({ part: "evening", day: "2026-01-15", now: 1080 });
  });
  test("Kurz nach Mitternacht gehört der Rückblick noch zum Tag davor", () => {
    expect(at("2026-01-14T22:59:00Z")).toEqual({ part: "evening", day: "2026-01-14", now: 1439 });
    expect(at("2026-01-14T23:30:00Z")).toEqual({ part: "evening", day: "2026-01-14", now: 1470 });
  });
  test("Zeitumstellungen: Es gilt die Uhr an der Wand", () => {
    expect(at("2026-03-29T02:00:00Z")).toEqual({ part: "morning", day: "2026-03-29", now: 240 });
    expect(at("2026-10-25T02:59:00Z")).toEqual({ part: "evening", day: "2026-10-24", now: 1679 });
  });
});

describe("diaryOf", () => {
  test("Nur der eigene Tag zählt, nach Mitternacht beginnt der nächste", () => {
    const rows = [row("2026-01-15T22:59:00Z", { mood: 4 }), row("2026-01-15T23:01:00Z", { mood: 1 }), row("2026-01-14T23:00:00Z", { mood: 2 })];
    expect(diaryOf(rows, "2026-01-15")).toMatchObject({ count: 2, mood: { value: 4, time: "23:59" } });
    expect(diaryOf(rows, "2026-01-16")).toMatchObject({ count: 1, mood: { value: 1, time: "0:01" } });
  });
  test("Der Tag eines Eintrags richtet sich nach seiner Zeitzone", () => {
    const rows = [row("2026-01-16T04:00:00Z", { time_zone: "America/New_York", caffeine_mg: 90 })];
    expect(diaryOf(rows, "2026-01-15")).toMatchObject({ count: 1, caffeine: { total: 90, last: "23:00" } });
    expect(diaryOf(rows, "2026-01-16")).toBeNull();
  });
  test("Letzter Stand bei Stimmung, Summe bei Koffein und Übungen, egal in welcher Reihenfolge", () => {
    const rows = [
      row("2026-01-15T19:00:00Z", { mood: 5, breathing_minutes: 3 }),
      row("2026-01-15T07:00:00Z", { mood: 2, stress: 4, caffeine_mg: 90 }),
      row("2026-01-15T13:30:00Z", { caffeine_mg: 80, meditation_minutes: 10 }),
      row("2026-01-15T18:00:00Z", { caffeine_mg: 0 }),
    ];
    const diary = diaryOf(rows, "2026-01-15")!;
    expect(diary).toMatchObject({ count: 4, mood: { value: 5, time: "20:00" }, stress: { value: 4, time: "8:00" }, energy: null, caffeine: { total: 170, last: "14:30" }, alcohol: null, pause: 13 });
    expect(diary.events).toEqual([{ at: 480, icon: "drop" }, { at: 870, icon: "wind" }, { at: 1140, icon: "pen" }, { at: 1200, icon: "wind" }]);
    expect(diaryOf([], "2026-01-15")).toBeNull();
  });
  test("Zeilen nennen nur, was eingetragen ist", () => {
    const rows = [row("2026-01-15T07:00:00Z", { mood: 4, caffeine_mg: 90, alcohol_drinks: 1.5 }), row("2026-01-15T09:00:00Z", { meditation_minutes: 1 })];
    expect(diaryRows(diaryOf(rows, "2026-01-15")!).map(({ name, value, detail }) => [name, value, detail])).toEqual([
      ["Stimmung", "gut", "Um 8:00 Uhr"],
      ["Koffein", "90 mg", "Zuletzt um 8:00 Uhr"],
      ["Alkohol", "1,5 Getränke", undefined],
      ["Atmen und Meditation", "1 Min.", undefined],
    ]);
    expect(diaryRows(diaryOf([row("2026-01-15T07:00:00Z", { caffeine_mg: 0, alcohol_drinks: 1 })], "2026-01-15")!).map(({ value, detail }) => [value, detail])).toEqual([["0 mg", undefined], ["1 Getränk", undefined]]);
    expect(diaryRows(diaryOf([row("2026-01-15T07:00:00Z")], "2026-01-15")!)).toEqual([]);
  });
});

test("Uhrzeiten vor Mitternacht und danach", () => {
  expect([-90, 0, 401, 1470].map(clockText)).toEqual(["22:30", "0:00", "6:41", "0:30"]);
});

test("Der Tag beginnt nur nach einer Nacht, nicht nach einem Nickerchen oder dem Sofa am Vorabend", () => {
  // `rise` zählt ab 18 Uhr am Vorabend.
  expect(isNight({ rise: 780, length: 440 })).toBe(true);
  expect(isNight({ rise: 1200, length: 60 })).toBe(false);
  expect(isNight({ rise: 270, length: 200 })).toBe(false);
});
