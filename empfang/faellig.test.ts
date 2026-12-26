import { describe, expect, it, test } from "vitest";
import { type AskedRow, dayAt, nextTask, nextValues, nightWithoutPhases, type SavedRow } from "./faellig";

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
  const MORNING = "2026-01-16T07:00:00Z";
  const next = (rows: AskedRow[], now = MORNING, names = NAMES) => nextValues(rows, names, new Date(now), "Europe/Berlin");
  const minuteLater = (time: string) => new Date(Date.parse(time) + 60_000).toISOString();
  const day = (ago: number) => dayAt(new Date(MORNING), "Europe/Berlin", ago);
  /** Mit Messungen beantwortet. */
  const full = (metric: string, on: string, asked_at: string): AskedRow => ({ metric, day: on, asked_at, answered_at: minuteLater(asked_at), misses: 0 });
  const empty = (metric: string, on: string, asked_at: string, misses = 1): AskedRow => ({ metric, day: on, asked_at, answered_at: minuteLater(asked_at), misses });
  const open = (metric: string, on: string, asked_at: string, misses = 1): AskedRow => ({ metric, day: on, asked_at, answered_at: null, misses });
  /** Die letzten sieben Tage, alle am 16. um 6 Uhr beantwortet. */
  const week = (metric: string) => [1, 2, 3, 4, 5, 6, 7].map((ago) => full(metric, day(ago), "2026-01-16T05:00:00Z"));

  test("am Anfang ein einziger unbekannter Messwert", () => expect(next([])).toEqual({ daysAgo: 1, metrics: ["puls"] }));

  test("Bekanntes zuerst, dahinter höchstens ein unbekannter Messwert", () => {
    expect(next([full("puls", day(1), "2026-01-16T06:00:00Z")])).toEqual({ daysAgo: 2, metrics: ["puls", "kalorien"] });
  });

  test("höchstens drei bekannte auf einmal, der jüngste Tag zuerst", () => {
    expect(next(NAMES.map((name) => full(name, day(2), "2026-01-15T12:00:00Z")))).toEqual({ daysAgo: 1, metrics: ["puls", "kalorien", "minuten"] });
  });

  test("ist alles da, fragt der Server nicht", () => expect(next(NAMES.flatMap((name) => week(name)))).toBeNull());

  test("nach 12 Uhr kommt gestern noch genau einmal", () => {
    const rows = week("puls");
    expect(next(rows, "2026-01-16T10:59:00Z", ["puls"])).toBeNull();
    expect(next(rows, "2026-01-16T11:00:00Z", ["puls"])).toEqual({ daysAgo: 1, metrics: ["puls"] });
    rows[0] = full("puls", day(1), "2026-01-16T11:00:00Z");
    expect(next(rows, "2026-01-16T18:00:00Z", ["puls"])).toBeNull();
  });

  test("nie beantwortet: nach einem Tag noch einmal, danach nur jede Woche", () => {
    const first = open("puls", day(1), MORNING);
    expect(next([first], "2026-01-17T06:59:00Z", ["puls"])).toBeNull();
    expect(next([first], "2026-01-17T07:00:00Z", ["puls"])).toMatchObject({ metrics: ["puls"] });
    // Ob der zweite Versuch demselben Tag galt oder einem anderen, ist egal.
    for (const both of [[first, open("puls", "2026-01-16", "2026-01-17T07:00:00Z")], [open("puls", day(1), "2026-01-17T07:00:00Z", 2)]]) {
      expect(next(both, "2026-01-24T06:59:00Z", ["puls"])).toBeNull();
      expect(next(both, "2026-01-24T07:00:00Z", ["puls"])).toMatchObject({ metrics: ["puls"] });
    }
  });

  test("fehlen mehrere Werte, kommen die Meldungen nicht Schlag auf Schlag", () => {
    const rows = [open("puls", day(1), MORNING)];
    expect(next(rows, "2026-01-16T09:59:00Z")).toBeNull();
    expect(next(rows, "2026-01-16T10:00:00Z")).toEqual({ daysAgo: 1, metrics: ["kalorien"] });
    // Bekanntes läuft in der Zwischenzeit weiter.
    expect(next([...rows, full("strecke", day(2), "2026-01-15T12:00:00Z")], "2026-01-16T07:05:00Z")).toEqual({ daysAgo: 1, metrics: ["strecke"] });
  });

  test("bricht ein bekannter Messwert ab, kommen die anderen danach ohne ihn dran", () => {
    const three = ["puls", "kalorien", "minuten"];
    // Alle drei gefragt, schon der erste brach ab.
    const rows = three.flatMap((name) => [...week(name).slice(1), open(name, day(1), MORNING)]);
    expect(next(rows, "2026-01-16T09:59:00Z", three)).toBeNull();
    expect(next(rows, "2026-01-16T10:00:00Z", three)).toEqual({ daysAgo: 1, metrics: ["puls"] });
    const again = [...rows.filter((row) => !(row.metric === "puls" && row.day === day(1))), open("puls", day(1), "2026-01-16T10:00:00Z", 2)];
    expect(next(again, "2026-01-16T13:00:00Z", three)).toEqual({ daysAgo: 1, metrics: ["kalorien"] });
    const answered = again.map((row) => (row.metric === "kalorien" && row.day === day(1) ? full("kalorien", day(1), "2026-01-16T13:00:00Z") : row));
    expect(next(answered, "2026-01-16T13:05:00Z", three)).toEqual({ daysAgo: 1, metrics: ["minuten"] });
  });

  test("ein Tag, der nie durchgeht, wird höchstens dreimal verlangt und hält die übrigen Tage nicht auf", () => {
    const rows = [full("puls", day(3), "2026-01-15T12:00:00Z"), open("puls", day(1), MORNING)];
    expect(next(rows, "2026-01-16T10:00:00Z", ["puls"])).toEqual({ daysAgo: 2, metrics: ["puls"] });
    const tired = [...week("puls").slice(1), open("puls", day(1), "2026-01-15T12:00:00Z", 3)];
    expect(next(tired, MORNING, ["puls"])).toBeNull();
  });

  test("ein Tag, der schon scheiterte, läuft einzeln und hält die verlässlichen Messwerte nicht auf", () => {
    // Beim Puls ging der 15. schief, der 14. danach klappte. Er gilt also weiter als verlässlich.
    const rows = [open("puls", day(1), "2026-01-16T01:00:00Z"), ...week("puls").slice(1), ...week("strecke").slice(1)];
    expect(next(rows, MORNING, ["puls", "strecke"])).toEqual({ daysAgo: 1, metrics: ["strecke", "puls"] });
    expect(next([...rows, full("strecke", day(1), "2026-01-16T06:30:00Z")], MORNING, ["puls", "strecke"])).toEqual({ daysAgo: 1, metrics: ["puls"] });
  });

  test("eine leere Antwort wird am nächsten Tag noch einmal geprüft, höchstens zweimal", () => {
    const rest = week("puls").slice(1);
    const afternoon = "2026-01-16T14:00:00Z";
    expect(next([...rest, empty("puls", day(1), afternoon)], "2026-01-17T13:00:00Z", ["puls"])).not.toMatchObject({ daysAgo: 2 });
    const later = rest.concat(full("puls", "2026-01-16", "2026-01-17T12:00:00Z"));
    expect(next([...later, empty("puls", day(1), afternoon)], "2026-01-17T13:00:00Z", ["puls"])).toBeNull();
    expect(next([...later, empty("puls", day(1), afternoon)], "2026-01-17T14:01:00Z", ["puls"])).toEqual({ daysAgo: 2, metrics: ["puls"] });
    expect(next([...later, empty("puls", day(1), afternoon, 3)], "2026-01-17T14:01:00Z", ["puls"])).toBeNull();
  });

  test("nur mit Messungen gilt ein Messwert als bekannt", () => {
    const rows = [...week("strecke").slice(1), empty("puls", day(2), "2026-01-15T12:00:00Z")];
    // Strecke steht vorn, denn beim Puls kam noch nie etwas an.
    expect(next(rows, MORNING, ["puls", "strecke"])).toEqual({ daysAgo: 1, metrics: ["strecke", "puls"] });
  });

  test("nach einer Pause ohne Fragen bleibt der Messwert bekannt", () => {
    expect(next(NAMES.flatMap((name) => week(name)), "2026-01-30T07:00:00Z")).toEqual({ daysAgo: 1, metrics: ["puls", "kalorien", "minuten"] });
  });

  test("Tageswechsel und 12 Uhr richten sich nach dem Ort, auch bei der Zeitumstellung", () => {
    const rows = [full("puls", "2026-03-28", "2026-03-29T06:00:00Z")];
    // 12 Uhr Sommerzeit ist 10 Uhr UTC.
    expect(next(rows, "2026-03-29T09:59:00Z", ["puls"])!.daysAgo).toBe(2);
    expect(next(rows, "2026-03-29T10:00:00Z", ["puls"])!.daysAgo).toBe(1);
  });

  test("spielt zwei Wochen durch: Ein Messwert fehlt immer, trotzdem kommt alles andere an, und es gibt nur wenige Meldungen", () => {
    const rows = new Map<string, AskedRow>();
    const got = new Map<string, Set<string>>(NAMES.map((name) => [name, new Set()]));
    let stops = 0;
    const from = Date.parse("2026-01-16T07:00:00Z");
    for (let time = from; time < from + 14 * 864e5; time += 30 * 60_000) {
      const now = new Date(time);
      const plan = nextValues([...rows.values()], NAMES, now, "Europe/Berlin");
      if (!plan) continue;
      const asked = dayAt(now, "Europe/Berlin", plan.daysAgo);
      for (const metric of plan.metrics) {
        const before = rows.get(`${metric} ${asked}`);
        rows.set(`${metric} ${asked}`, { metric, day: asked, asked_at: now.toISOString(), answered_at: before?.answered_at ?? null, misses: (before?.misses ?? 0) + 1 });
      }
      for (const metric of plan.metrics) {
        // Den Puls gibt es bis zum 19., danach bricht iOS bei ihm ab.
        if (metric === "puls" && now >= new Date("2026-01-19T00:00:00Z")) { stops++; break; }
        Object.assign(rows.get(`${metric} ${asked}`)!, { answered_at: new Date(time + 1000).toISOString(), misses: 0 });
        got.get(metric)!.add(asked);
      }
    }
    // Die Woche davor und die zwei Wochen selbst, vom 9. bis zum 29. Januar.
    for (const metric of NAMES.slice(1)) expect(got.get(metric)!.size, metric).toBe(21);
    expect(stops).toBeLessThanOrEqual(5);
  });
});
