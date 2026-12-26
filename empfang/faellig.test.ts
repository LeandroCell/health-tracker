import { describe, expect, it, test } from "vitest";
import { type AskedRow, nextTask, nextValues, nightWithoutPhases, type SavedRow } from "./faellig";

const ZONE = "Europe/Berlin";
const now = new Date("2026-01-16T07:00:00Z"); // 8 Uhr in Berlin
const row = (day: string, metric: string, updated_at = "2026-01-16T06:50:00Z"): SavedRow => ({ day, metric, updated_at });
const week = ["15", "14", "13", "12", "11", "10", "09"].map((day) => row(`2026-01-${day}`, "steps"));
const night = row("2026-01-16", "sleep_minutes");
/** Alles, was über zehn Minuten hinweg an die Reihe kommt. */
const tasks = (rows: SavedRow[], at = now, zone = ZONE) =>
  [...new Set(Array.from({ length: 10 }, (_, minute) => nextTask(rows, new Date(+at + minute * 60_000), zone)))].sort();

describe("Was als Nächstes fehlt", () => {
  it("nichts, wenn die Nacht und alle sieben Tage da sind", () => expect(tasks([...week, night])).toEqual([null]));
  it("die letzte Nacht", () => expect(tasks(week)).toEqual([0]));
  it("ein fehlender Tag", () => expect(tasks([...week.filter(({ day }) => day !== "2026-01-12"), night])).toEqual([4]));
  it("ohne Werte kommt alles nacheinander dran, auch wenn ein Tag nie Werte bekommt", () => expect(tasks([])).toEqual([0, 1, 2, 3, 4, 5, 6, 7]));
  it("Schlaf allein macht einen Tag nicht vollständig", () =>
    expect(tasks([night, row("2026-01-15", "sleep_minutes"), ...week.slice(1)])).toEqual([1]));
  it("die Nacht noch einmal nach einer Stunde, falls man weitergeschlafen hat", () =>
    expect(tasks([...week, row("2026-01-16", "sleep_minutes", "2026-01-16T05:55:00Z")])).toEqual([0]));
  it("gestern noch einmal nach drei Stunden, falls die Uhr spät überträgt", () =>
    expect(tasks([night, row("2026-01-15", "steps", "2026-01-16T03:55:00Z"), ...week.slice(1)])).toEqual([1]));
  it("ältere Tage nur einmal", () =>
    expect(tasks([night, week[0]!, ...week.slice(1).map((r) => ({ ...r, updated_at: "2026-01-10T00:00:00Z" }))])).toEqual([null]));
  it.each([["um 4 Uhr", "2026-01-16T03:00:00Z"], ["ab 14 Uhr", "2026-01-16T13:00:00Z"]])("keine Nacht %s", (_, time) =>
    expect(tasks(week.map((r) => ({ ...r, updated_at: time })), new Date(time))).toEqual([null]));
  it("der Tag richtet sich nach dem Ort", () => {
    const late = new Date("2026-01-15T23:30:00Z");
    const fresh = week.map((r) => ({ ...r, updated_at: "2026-01-15T23:20:00Z" }));
    expect(tasks(fresh, late)).toEqual([null]);
    expect(tasks(fresh.slice(1), late)).toEqual([1]);
    expect(tasks(fresh.slice(1), late, "America/New_York")).toEqual([7]);
  });
  it.each([["2026-03-30T07:00:00Z", "2026-03-29"], ["2026-10-26T08:00:00Z", "2026-10-25"]])("Zeitumstellung vor %s", (time, yesterday) => {
    const at = new Date(time);
    const day = (ago: number) => new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - ago)).toISOString().slice(0, 10);
    const rows = [row(day(0), "sleep_minutes", time), ...[1, 2, 3, 4, 5, 6, 7].map((ago) => row(day(ago), "steps", time))];
    expect(day(1)).toBe(yesterday);
    expect(tasks(rows, at)).toEqual([null]);
    expect(tasks(rows.filter((r) => r.day !== yesterday), at)).toEqual([1]);
  });
});

describe("Nächte ohne Phasen", () => {
  const nights = ["16", "15", "14", "09"].map((day) => row(`2026-01-${day}`, "sleep_minutes"));
  const missing = (starts: string[], rows = nights, at = now) => nightWithoutPhases(rows, starts, at, ZONE);
  it("die jüngste zuerst, dann die nächste", () => {
    expect(missing([])).toBe(0);
    expect(missing(["2026-01-15T22:00:00Z"])).toBe(1);
    expect(missing(["2026-01-15T22:00:00Z", "2026-01-15T05:00:00Z", "2026-01-13T17:00:00Z"])).toBe(7);
    expect(missing(["2026-01-15T22:00:00Z", "2026-01-15T05:00:00Z", "2026-01-13T17:00:00Z", "2026-01-08T23:00:00Z"])).toBeNull();
  });
  it("fragt nicht nach Nächten ohne Schlaf und nicht weiter als sieben Tage zurück", () => {
    expect(missing([], [row("2026-01-08", "sleep_minutes"), ...week])).toBeNull();
  });
});

describe("weitere Messwerte", () => {
  const NAMES = ["puls", "kalorien", "minuten", "strecke", "treppen"];
  const MORNING = new Date("2026-01-16T07:00:00Z");
  const next = (rows: AskedRow[], now = MORNING, names = NAMES) => nextValues(rows, names, now, "Europe/Berlin");
  /** Gefragt und eine Minute später beantwortet. */
  const answered = (metric: string, day: string, asked_at: string): AskedRow => ({ metric, day, asked_at, answered_at: new Date(Date.parse(asked_at) + 60_000).toISOString() });
  const open = (metric: string, day: string, asked_at: string): AskedRow => ({ metric, day, asked_at, answered_at: null });
  /** Die letzten sieben Tage, alle vollständig am 16. um 6:00 Uhr beantwortet. */
  const week = (metric: string, asked = "2026-01-16T05:00:00Z") => Array.from({ length: 7 }, (_, index) => answered(metric, `2026-01-${String(15 - index).padStart(2, "0")}`, asked));

  test("am Anfang ein einziger unbekannter Messwert", () => expect(next([])).toEqual({ daysAgo: 1, metrics: ["puls"] }));

  test("Bekanntes zuerst, dahinter höchstens ein unbekannter Messwert", () => {
    expect(next([answered("puls", "2026-01-15", "2026-01-16T06:00:00Z")])).toEqual({ daysAgo: 2, metrics: ["puls", "kalorien"] });
  });

  test("höchstens drei bekannte auf einmal, der jüngste Tag zuerst", () => {
    const rows = NAMES.map((name) => answered(name, "2026-01-14", "2026-01-15T12:00:00Z"));
    expect(next(rows)).toEqual({ daysAgo: 1, metrics: ["puls", "kalorien", "minuten"] });
  });

  test("ist alles da, fragt der Server nicht", () => expect(next(NAMES.flatMap((name) => week(name)))).toBeNull());

  test("nach 12 Uhr kommt gestern noch genau einmal", () => {
    const rows = week("puls");
    expect(next(rows, new Date("2026-01-16T10:59:00Z"), ["puls"])).toBeNull();
    expect(next(rows, new Date("2026-01-16T11:00:00Z"), ["puls"])).toEqual({ daysAgo: 1, metrics: ["puls"] });
    rows[0] = answered("puls", "2026-01-15", "2026-01-16T11:00:00Z");
    expect(next(rows, new Date("2026-01-16T18:00:00Z"), ["puls"])).toBeNull();
  });

  test("nie beantwortet: nach einem Tag noch einmal, danach nur jede Woche", () => {
    const first = open("puls", "2026-01-15", "2026-01-16T07:00:00Z");
    expect(next([first], new Date("2026-01-17T06:59:00Z"), ["puls"])).toBeNull();
    expect(next([first], new Date("2026-01-17T07:00:00Z"), ["puls"])).toEqual({ daysAgo: 1, metrics: ["puls"] });
    const both = [first, open("puls", "2026-01-16", "2026-01-17T07:00:00Z")];
    expect(next(both, new Date("2026-01-24T06:59:00Z"), ["puls"])).toBeNull();
    expect(next(both, new Date("2026-01-24T07:00:00Z"), ["puls"])).toEqual({ daysAgo: 1, metrics: ["puls"] });
  });

  test("ein stummer Messwert hält die anderen nicht auf", () => {
    expect(next([open("puls", "2026-01-15", "2026-01-16T06:59:00Z")])).toEqual({ daysAgo: 1, metrics: ["kalorien"] });
  });

  test("ging eine Antwort verloren, kommt die Frage nach einer Stunde wieder", () => {
    const rows = [...week("puls").slice(1), open("puls", "2026-01-15", "2026-01-16T06:30:00Z")];
    expect(next(rows, new Date("2026-01-16T07:29:00Z"), ["puls"])).toBeNull();
    expect(next(rows, new Date("2026-01-16T07:30:00Z"), ["puls"])).toEqual({ daysAgo: 1, metrics: ["puls"] });
  });

  test("kommt drei Tage lang nichts, gilt der Messwert wieder als unbekannt", () => {
    const rows = [...week("puls"), open("puls", "2026-01-18", "2026-01-19T08:00:00Z")];
    expect(next(rows, new Date("2026-01-19T09:30:00Z"), ["puls"])).toBeNull();
    expect(next(rows, new Date("2026-01-26T08:00:00Z"), ["puls"])).toEqual({ daysAgo: 1, metrics: ["puls"] });
  });

  test("nach einer Pause ohne Fragen bleibt der Messwert bekannt", () => {
    expect(next(NAMES.flatMap((name) => week(name)), new Date("2026-01-30T07:00:00Z"))).toEqual({ daysAgo: 1, metrics: ["puls", "kalorien", "minuten"] });
  });

  test("Tageswechsel und 12 Uhr richten sich nach dem Ort, auch bei der Zeitumstellung", () => {
    const rows = [answered("puls", "2026-03-28", "2026-03-29T06:00:00Z")];
    // 12 Uhr Sommerzeit ist 10 Uhr UTC.
    expect(next(rows, new Date("2026-03-29T09:59:00Z"), ["puls"])!.daysAgo).toBe(2);
    expect(next(rows, new Date("2026-03-29T10:00:00Z"), ["puls"])!.daysAgo).toBe(1);
  });
});
