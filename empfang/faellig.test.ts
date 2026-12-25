import { describe, expect, it } from "vitest";
import { nextTask, nightWithoutPhases, type SavedRow } from "./faellig";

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
