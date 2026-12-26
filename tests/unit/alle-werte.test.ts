import type { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createDatabase, queryAs } from "../support/supabase";

// Erfundene Personen, Schlüssel und Werte, nur für diese Tests.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const KEYS: Record<string, string> = { [PERSON_A]: hash("ht_a"), [PERSON_B]: hash("ht_b") };
const DAY = "2026-01-15";
type Hour = { hour: number; samples: number; total: number; minimum: number; maximum: number };

let db: PGlite;
beforeAll(async () => { db = await createDatabase(); });
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec("truncate health_values, health_requests, sync_runs, ingest_keys");
  for (const [person, key] of Object.entries(KEYS)) await db.query("insert into ingest_keys (key_hash, person_id) values ($1, $2)", [key, person]);
});

const asServer = async <T>(sql: string, params: unknown[]) => (await queryAs(db, "service_role", null, sql, params)).rows as T[];
const save = async (hours: Hour[], { key = KEYS[PERSON_A]!, metric = "heart_rate", day = DAY, unit = "count/min" } = {}) =>
  (await asServer<{ run: boolean }>(
    "select save_health_values(p_key_hash => $1, p_time_zone => 'Europe/Berlin', p_metric => $2, p_day => $3, p_unit => $4, p_hours => $5) as run",
    [key, metric, day, unit, JSON.stringify(hours)]))[0]!.run;
const ask = async (metrics: string[], { key = KEYS[PERSON_A]!, day = DAY } = {}) =>
  (await asServer<{ asked: boolean }>("select ask_health_values(p_key_hash => $1, p_day => $2, p_metrics => $3) as asked", [key, day, metrics]))[0]!.asked;
const stored = async (person = PERSON_A) => (await db.query<{ row: string }>(
  `select concat_ws(' ', metric, day, hour, source, samples, total, minimum, average, maximum) as row from health_values where person_id = $1 order by metric, day, source, hour`, [person])).rows.map(({ row }) => row);
const requests = async (person = PERSON_A) => (await db.query<{ row: string }>(
  "select concat_ws(' ', metric, day, (answered_at is not null)::text, misses) as row from health_requests where person_id = $1 order by metric, day", [person])).rows.map(({ row }) => row);

const PULSE: Hour[] = [
  { hour: 7, samples: 2, total: 120, minimum: 55, maximum: 65 },
  { hour: 18, samples: 1, total: 150, minimum: 150, maximum: 150 },
];
const SAVED = ["heart_rate 2026-01-15 7 apple 2 120 55 60 65", "heart_rate 2026-01-15 18 apple 1 150 150 150 150", "heart_rate 2026-01-15 24 apple 3 270 55 90 150"];

test("speichert die Stunden und rechnet den Tag daraus", async () => {
  expect(await save(PULSE)).toBe(true);
  expect(await stored()).toEqual(SAVED);
  expect((await db.query("select accepted_count from sync_runs")).rows).toEqual([{ accepted_count: 2 }]);
});

test("zweimal senden ergibt dasselbe, eine Korrektur ersetzt den ganzen Tag", async () => {
  await save(PULSE);
  await save(PULSE);
  expect(await stored()).toEqual(SAVED);
  await save([PULSE[0]!]);
  expect(await stored()).toEqual([SAVED[0], "heart_rate 2026-01-15 24 apple 2 120 55 60 65"]);
});

test("eine leere Antwort löscht nichts und gilt trotzdem als Antwort", async () => {
  await save(PULSE);
  await ask(["heart_rate"]);
  await db.exec("update health_requests set answered_at = null");
  expect(await save([])).toBe(true);
  expect(await stored()).toEqual(SAVED);
  expect(await requests()).toEqual(["heart_rate 2026-01-15 true 1"]);
  // Unter „Zuletzt angekommen“ stünde sonst „0 Werte“.
  expect((await db.query("select accepted_count from sync_runs")).rows).toEqual([{ accepted_count: 2 }]);
});

test("andere Tage, Messwerte, Quellen und Personen bleiben unberührt", async () => {
  await db.query(`insert into health_values (person_id, metric, source, day, hour, samples, total, minimum, average, maximum, unit, time_zone)
    values ($1, 'heart_rate', 'garmin', $2, 24, 1, 61, 61, 61, 61, 'count/min', 'Europe/Berlin')`, [PERSON_A, DAY]);
  await save(PULSE, { key: KEYS[PERSON_B]! });
  await save(PULSE, { day: "2026-01-14" });
  await save([{ hour: 9, samples: 1, total: 12.5, minimum: 12.5, maximum: 12.5 }], { metric: "active_kcal", unit: "kcal" });
  await save([PULSE[0]!]);
  expect(await stored(PERSON_B)).toEqual(SAVED);
  expect(await stored()).toEqual([
    "active_kcal 2026-01-15 9 apple 1 12.5 12.5 12.5 12.5", "active_kcal 2026-01-15 24 apple 1 12.5 12.5 12.5 12.5",
    ...SAVED.map((row) => row.replace("01-15", "01-14")),
    SAVED[0], "heart_rate 2026-01-15 24 apple 2 120 55 60 65", "heart_rate 2026-01-15 24 garmin 1 61 61 61 61",
  ]);
});

test("fragen merkt sich Messwert und Tag und zählt, wie oft nichts kam", async () => {
  expect(await ask(["heart_rate", "vo2max"])).toBe(true);
  expect(await requests()).toEqual(["heart_rate 2026-01-15 false 1", "vo2max 2026-01-15 false 1"]);
  await ask(["vo2max"]);
  await save(PULSE);
  expect(await requests()).toEqual(["heart_rate 2026-01-15 true 0", "vo2max 2026-01-15 false 2"]);
  // Noch einmal fragen behält die frühere Antwort. Eine leere Antwort zählt weiter mit.
  await ask(["heart_rate"]);
  await save([]);
  expect(await requests()).toEqual(["heart_rate 2026-01-15 true 1", "vo2max 2026-01-15 false 2"]);
  await save(PULSE);
  expect(await requests()).toEqual(["heart_rate 2026-01-15 true 0", "vo2max 2026-01-15 false 2"]);
  expect(await requests(PERSON_B)).toEqual([]);
});

test("ein gesperrter Schlüssel fragt und speichert nichts", async () => {
  await db.exec("update ingest_keys set revoked_at = now()");
  expect(await save(PULSE)).toBe(false);
  expect(await ask(["heart_rate"])).toBe(false);
  expect([await stored(), await requests()]).toEqual([[], []]);
});

test("unmögliche Zeilen speichert die Datenbank nicht, auch nicht zur Hälfte", async () => {
  await save(PULSE);
  for (const broken of [{ hour: 24 }, { hour: -1 }, { samples: 0 }, { minimum: 70 }]) {
    await expect(save([PULSE[1]!, { ...PULSE[0]!, ...broken }])).rejects.toThrow();
  }
  await expect(save(PULSE, { metric: "Heart Rate" })).rejects.toThrow();
  expect(await stored()).toEqual(SAVED);
});

test("Herunterladen enthält beides, Löschen entfernt beides, das andere Konto bleibt", async () => {
  for (const key of Object.values(KEYS)) { await ask(["vo2max"], { key }); await save(PULSE, { key }); }
  const claims = { sub: PERSON_A, role: "authenticated", aal: "aal1" };
  const { rows } = await queryAs(db, "authenticated", claims, "select export_my_data() as data");
  const { data } = rows[0] as { data: Record<string, Record<string, unknown>[]> };
  expect(data.health_values).toHaveLength(3);
  expect(data.health_requests).toHaveLength(2);
  expect(data.health_values![0]).not.toHaveProperty("person_id");
  await queryAs(db, "authenticated", claims, "select delete_my_data()");
  expect([await stored(), await requests()]).toEqual([[], []]);
  expect([await stored(PERSON_B), await requests(PERSON_B)]).toEqual([SAVED, ["heart_rate 2026-01-15 true 0", "vo2max 2026-01-15 false 1"]]);
});

test("die Kontrollabfrage aus der Anleitung liefert, was dort steht", async () => {
  const guide = readFileSync("docs/supabase-einrichten.md", "utf8").split("## 18. ")[1]!;
  const expected = [...guide.match(/genau eine Zeile mit (.*):/)![1]!.matchAll(/`(\w+)`/g)].map(([, value]) => value);
  const { rows } = await db.query<Record<string, unknown>>(guide.match(/```sql\n([\s\S]*?)```/)![1]!);
  expect(rows.map((row) => Object.values(row).map(String))).toEqual([expected]);
});
