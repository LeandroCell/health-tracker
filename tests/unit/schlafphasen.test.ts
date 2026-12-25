import type { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createDatabase } from "../support/supabase";

// Erfundene Personen, Schlüssel und Nächte, nur für diese Tests.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const KEYS: Record<string, string> = { [PERSON_A]: hash("ht_a"), [PERSON_B]: hash("ht_b") };

type Segment = [start: string, end: string, phase: string];
type Metric = { day: string; metric: string; value: number };

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});
afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("truncate daily_metrics, sleep_segments, sync_runs, ingest_keys");
  for (const [person, key] of Object.entries(KEYS)) await db.query("insert into ingest_keys (key_hash, person_id) values ($1, $2)", [key, person]);
});

/** Speichert mit den Rechten des Servers, so wie der Empfang. */
async function save(segments: Segment[], { person = PERSON_A, timeZone = "Europe/Berlin", metrics = [] as Metric[], rejected = 0 } = {}) {
  const sleep = segments.map(([start, end, phase]) => ({ start, end, phase }));
  await db.exec("set role service_role");
  try {
    const { rows } = await db.query<{ run: string | null }>(
      "select save_ingest(p_key_hash => $1, p_time_zone => $2, p_metrics => $3, p_rejected_count => $4, p_sleep_segments => $5) as run",
      [KEYS[person], timeZone, JSON.stringify(metrics), rejected, JSON.stringify(sleep)],
    );
    return rows[0]!.run;
  } finally {
    await db.exec("reset role");
  }
}

const segments = async (person = PERSON_A) =>
  (await db.query<{ row: string }>(
    `select to_char(start_at at time zone 'UTC', 'DD HH24:MI') || '-' || to_char(end_at at time zone 'UTC', 'HH24:MI') || ' ' || phase || ' ' || source as row
     from sleep_segments where person_id = $1 order by start_at, phase`, [person])).rows.map(({ row }) => row);

const minutes = async (person = PERSON_A, source = "apple") =>
  Object.fromEntries((await db.query<{ day: string; value: number }>(
    "select day::text, value from daily_metrics where person_id = $1 and metric = 'sleep_minutes' and source = $2 order by day", [person, source])).rows.map(({ day, value }) => [day, value]));

const NIGHT: Segment[] = [
  ["2026-01-14T22:00:00Z", "2026-01-15T00:00:00Z", "core"],
  ["2026-01-15T00:00:00Z", "2026-01-15T00:10:00Z", "awake"],
  ["2026-01-15T00:10:00Z", "2026-01-15T01:40:00Z", "deep"],
  ["2026-01-15T01:40:00Z", "2026-01-15T05:00:00Z", "rem"],
];
const SAVED = ["14 22:00-00:00 core apple", "15 00:00-00:10 awake apple", "15 00:10-01:40 deep apple", "15 01:40-05:00 rem apple"];

test("speichert die Phasen und rechnet die Schlafdauer ohne Wachzeit aus", async () => {
  expect(await save(NIGHT)).toMatch(/^[0-9a-f-]{36}$/);
  expect(await segments()).toEqual(SAVED);
  expect(await minutes()).toEqual({ "2026-01-15": 410 });
});

test("zweimal senden ergibt dasselbe", async () => {
  await save(NIGHT);
  await save(NIGHT);
  expect(await segments()).toEqual(SAVED);
  expect(await minutes()).toEqual({ "2026-01-15": 410 });
});

test("eine korrigierte Nacht ersetzt die alte ganz", async () => {
  await save(NIGHT);
  await save([["2026-01-14T22:30:00Z", "2026-01-15T04:30:00Z", "core"]]);
  expect(await segments()).toEqual(["14 22:30-04:30 core apple"]);
  expect(await minutes()).toEqual({ "2026-01-15": 360 });
});

test("die Nächte davor und danach bleiben stehen", async () => {
  await save([["2026-01-13T22:00:00Z", "2026-01-14T05:00:00Z", "core"], ...NIGHT, ["2026-01-15T22:00:00Z", "2026-01-16T04:00:00Z", "core"]]);
  await save([["2026-01-14T23:00:00Z", "2026-01-15T00:00:00Z", "deep"]]);
  expect(await segments()).toEqual(["13 22:00-05:00 core apple", "14 23:00-00:00 deep apple", "15 22:00-04:00 core apple"]);
  expect(await minutes()).toEqual({ "2026-01-14": 420, "2026-01-15": 60, "2026-01-16": 360 });
});

test("die Nacht wechselt um 18 Uhr am Ort", async () => {
  await save([["2026-01-15T16:59:00Z", "2026-01-15T17:30:00Z", "core"], ["2026-01-15T17:00:00Z", "2026-01-15T17:20:00Z", "deep"]]);
  expect(await minutes()).toEqual({ "2026-01-15": 31, "2026-01-16": 20 });
  // Ersetzt nur die spätere Nacht, das Nickerchen eine Minute vor der Grenze bleibt.
  await save([["2026-01-15T21:00:00Z", "2026-01-16T05:00:00Z", "core"]]);
  expect(await segments()).toEqual(["15 16:59-17:30 core apple", "15 21:00-05:00 core apple"]);
});

test("die Zeitzone der Übertragung bestimmt den Tag", async () => {
  await save([["2026-01-15T04:00:00Z", "2026-01-15T12:00:00Z", "core"]], { timeZone: "America/New_York" });
  await save([["2026-01-15T13:00:00Z", "2026-01-15T20:00:00Z", "core"]], { timeZone: "Asia/Tokyo" });
  expect(await minutes()).toEqual({ "2026-01-15": 480, "2026-01-16": 420 });
});

test("ersetzt auch auf Reisen genau die gesendete Nacht", async () => {
  // Die Nickerchen um 15 Uhr in New York lägen nach Berliner Zeit schon in der nächsten Nacht.
  const timeZone = "America/New_York";
  await save([
    ["2026-01-14T20:00:00Z", "2026-01-14T20:30:00Z", "core"],
    ["2026-01-15T04:00:00Z", "2026-01-15T11:00:00Z", "core"],
    ["2026-01-15T20:00:00Z", "2026-01-15T20:30:00Z", "rem"],
    ["2026-01-16T04:00:00Z", "2026-01-16T10:00:00Z", "core"],
  ], { timeZone });
  expect(await minutes()).toEqual({ "2026-01-14": 30, "2026-01-15": 450, "2026-01-16": 360 });
  await save([["2026-01-15T05:00:00Z", "2026-01-15T10:00:00Z", "deep"]], { timeZone });
  expect(await segments()).toEqual(["14 20:00-20:30 core apple", "15 05:00-10:00 deep apple", "16 04:00-10:00 core apple"]);
  expect(await minutes()).toEqual({ "2026-01-14": 30, "2026-01-15": 300, "2026-01-16": 360 });
  expect((await db.query("select distinct time_zone from sleep_segments")).rows).toEqual([{ time_zone: timeZone }]);
});

test.each([
  ["rundet ab 30 Sekunden auf", "2026-01-15T05:00:30Z", { "2026-01-15": 421 }],
  ["rundet darunter ab", "2026-01-15T05:00:29Z", { "2026-01-15": 420 }],
  ["genau 24 Stunden gehen noch", "2026-01-15T22:00:00Z", { "2026-01-15": 1440 }],
  ["eine Minute mehr nicht", "2026-01-15T22:01:00Z", {}],
])("Schlafdauer: %s", async (_, end, expected) => {
  await save([["2026-01-14T22:00:00Z", end, "core"]]);
  expect(await minutes()).toEqual(expected);
});

test.each([
  ["Sommerzeit beginnt", "2026-03-28T22:00:00Z", "2026-03-29T05:00:00Z", "2026-03-29", "2026-03-28T17:00:00Z", "2026-03-29T16:00:00Z"],
  ["Sommerzeit endet", "2026-10-24T21:00:00Z", "2026-10-25T06:00:00Z", "2026-10-25", "2026-10-24T16:00:00Z", "2026-10-25T17:00:00Z"],
])("Zeitumstellung: %s", async (_, start, end, day, from, until) => {
  const after = (time: string, amount: number) => new Date(Date.parse(time) + amount * 60_000).toISOString();
  await save([[start, end, "core"]]);
  expect(await minutes()).toEqual({ [day]: (Date.parse(end) - Date.parse(start)) / 60_000 });
  // Die erste und die letzte Minute gehören noch zur Nacht, die Minuten daneben nicht.
  await save([[from, after(from, 1), "core"], [after(until, -1), until, "core"]]);
  expect(await minutes()).toEqual({ [day]: 2 });
  await save([[after(from, -1), from, "core"], [until, after(until, 1), "core"]]);
  expect((await minutes())[day]).toBe(2);
  expect(await segments()).toHaveLength(4);
});

test("überschneiden sich Phasen, zählt die Zeit einmal", async () => {
  await save([["2026-01-14T22:00:00Z", "2026-01-15T02:00:00Z", "unspecified"], ["2026-01-14T23:00:00Z", "2026-01-15T03:00:00Z", "core"], ["2026-01-15T02:30:00Z", "2026-01-15T02:45:00Z", "awake"]]);
  expect(await minutes()).toEqual({ "2026-01-15": 300 });
});

test("kommt dieselbe Phase doppelt vor, gilt der letzte Eintrag", async () => {
  await save([["2026-01-14T22:00:00Z", "2026-01-15T04:00:00Z", "core"], ["2026-01-14T22:00:00Z", "2026-01-15T03:00:00Z", "core"]]);
  expect(await segments()).toEqual(["14 22:00-03:00 core apple"]);
  expect(await minutes()).toEqual({ "2026-01-15": 300 });
});

test.each([
  ["nur Wachzeit", [["2026-01-14T23:00:00Z", "2026-01-15T00:00:00Z", "awake"]]],
  ["weniger als eine halbe Minute", [["2026-01-14T23:00:00Z", "2026-01-14T23:00:20Z", "core"]]],
  ["mehr als ein ganzer Tag", [["2026-01-14T23:00:00Z", "2026-01-16T23:00:00Z", "core"]]],
  ["gar keine Phase", []],
] as [string, Segment[]][])("ändert eine gespeicherte Nacht nicht: %s", async (_, sent) => {
  await save(NIGHT);
  await save(sent);
  expect(await segments()).toEqual(SAVED);
  expect(await minutes()).toEqual({ "2026-01-15": 410 });
});

test("der mitgeschickte Tageswert gilt nur für Nächte ohne Phasen", async () => {
  await save(NIGHT, { metrics: [
    { day: "2026-01-14", metric: "sleep_minutes", value: 333 },
    { day: "2026-01-15", metric: "sleep_minutes", value: 999 },
    { day: "2026-01-15", metric: "steps", value: 8240 },
  ] });
  expect(await minutes()).toEqual({ "2026-01-14": 333, "2026-01-15": 410 });
  expect((await db.query("select value from daily_metrics where metric = 'steps'")).rows).toEqual([{ value: 8240 }]);
});

test("Werte von Garmin und von Hand bleiben stehen", async () => {
  for (const source of ["garmin", "manual"]) {
    await db.query("insert into daily_metrics (person_id, day, metric, source, value, time_zone) values ($1, '2026-01-15', 'sleep_minutes', $2, 400, 'Europe/Berlin')", [PERSON_A, source]);
  }
  await db.query("insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone) values ($1, '2026-01-14T22:00:00Z', '2026-01-14T22:30:00Z', 'core', 'garmin', 'Europe/Berlin'), ($1, '2026-01-14T23:15:00Z', '2026-01-14T23:30:00Z', 'rem', 'garmin', 'Europe/Berlin')", [PERSON_A]);
  await save(NIGHT);
  expect(await segments()).toEqual(["14 22:00-22:30 core garmin", "14 23:15-23:30 rem garmin", ...SAVED.slice(1)]);
  expect(await minutes(PERSON_A, "garmin")).toEqual({ "2026-01-15": 400 });
  expect(await minutes(PERSON_A, "manual")).toEqual({ "2026-01-15": 400 });
});

test("die Nacht des anderen Kontos bleibt unberührt", async () => {
  await save(NIGHT, { person: PERSON_B });
  await save([["2026-01-14T23:00:00Z", "2026-01-15T00:00:00Z", "deep"]]);
  expect(await segments(PERSON_B)).toEqual(SAVED);
  expect(await minutes(PERSON_B)).toEqual({ "2026-01-15": 410 });
});

test("ein gesperrter Schlüssel speichert und löscht nichts", async () => {
  await save(NIGHT);
  await db.exec("update ingest_keys set revoked_at = now()");
  expect(await save([["2026-01-14T23:00:00Z", "2026-01-15T00:00:00Z", "deep"]])).toBeNull();
  expect(await segments()).toEqual(SAVED);
});

test("scheitert eine Phase, bleibt die alte Nacht ganz erhalten", async () => {
  await save(NIGHT);
  const metrics = [{ day: "2026-01-15", metric: "steps", value: 1 }];
  await expect(save([["2026-01-14T23:00:00Z", "2026-01-15T00:00:00Z", "deep"], ["2026-01-15T01:00:00Z", "2026-01-15T02:00:00Z", "nap"]], { metrics })).rejects.toThrow();
  expect(await segments()).toEqual(SAVED);
  expect((await db.query("select metric from daily_metrics")).rows).toEqual([{ metric: "sleep_minutes" }]);
  expect((await db.query("select id from sync_runs")).rows).toHaveLength(1);
});

test("zählt Tageswerte und Phasen zusammen", async () => {
  await save(NIGHT, { metrics: [{ day: "2026-01-15", metric: "steps", value: 1 }], rejected: 2 });
  expect((await db.query("select accepted_count, rejected_count from sync_runs")).rows).toEqual([{ accepted_count: 5, rejected_count: 2 }]);
});

test("die jetzige App sendet ohne Phasen weiter wie bisher", async () => {
  await save(NIGHT);
  await db.query("select save_ingest(p_key_hash => $1, p_time_zone => 'Europe/Berlin', p_metrics => $2, p_rejected_count => 0)", [KEYS[PERSON_A], JSON.stringify([{ day: "2026-01-16", metric: "sleep_minutes", value: 420 }])]);
  expect(await segments()).toEqual(SAVED);
  expect(await minutes()).toEqual({ "2026-01-15": 410, "2026-01-16": 420 });
});

test("eine Übertragung mit Phasen sperrt die Schlafdaten der Person bis zum Ende", async () => {
  // Der Nachbau hat nur eine Verbindung. Geprüft wird deshalb die Sperre, nicht zwei echte gleichzeitige Übertragungen.
  const locks = async (sent: object[], people = [PERSON_A]) => db.transaction(async (tx) => {
    for (const person of people) await tx.query("select save_ingest($1, 'Europe/Berlin', '[]', 0, $2)", [KEYS[person], JSON.stringify(sent)]);
    return (await tx.query("select 1 from pg_locks where locktype = 'advisory' and mode = 'ExclusiveLock'")).rows.length;
  });
  const night = [{ start: "2026-01-14T22:00:00Z", end: "2026-01-15T04:00:00Z", phase: "core" }];
  expect(await locks(night)).toBe(1);
  expect(await locks(night, [PERSON_A, PERSON_B])).toBe(2);
  expect(await locks([])).toBe(0);
});

test("5000 Phasen auf einmal sind kein Problem", async () => {
  const start = Date.parse("2026-01-01T00:00:00Z");
  const at = (index: number) => new Date(start + index * 5 * 60_000).toISOString();
  await save(Array.from({ length: 5000 }, (_, index): Segment => [at(index), at(index + 1), index % 2 ? "awake" : "core"]));
  expect(await segments()).toHaveLength(5000);
});
