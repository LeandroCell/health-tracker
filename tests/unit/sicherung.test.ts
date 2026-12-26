import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { NOT_INCLUDED, TABLES, backUp, restore } from "../../supabase/sicherung.mjs";
import { createDatabase, tableFetch } from "../support/supabase";

// Erfundene Personen, Werte und Schlüssel, nur für diese Tests.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const SOURCE = { url: "https://quelle.supabase.co", key: "geheim-quelle", password: "ein langes erfundenes Passwort" };
const TARGET = { url: "https://ziel.supabase.co", key: "geheim-ziel", password: SOURCE.password };
const users = [{ id: PERSON_A, email: "a@example.test", phone: "", factors: [{ id: "x" }] }, { id: PERSON_B, email: "b@example.test", phone: "", factors: [] }];

let source: PGlite;
let target: PGlite;
let folder: string;

beforeAll(async () => {
  [source, target] = await Promise.all([createDatabase(), createDatabase()]);
});

afterAll(() => Promise.all([source.close(), target.close()]));

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "sicherung-"));
  for (const db of [source, target]) await db.exec("truncate shares, daily_metrics, sleep_segments, sync_runs, ingest_keys, entries, entry_fields, weight_profile, weight_entries, weight_photos, settings, habits, habit_checks, foods, food_log, nutrition_goals, recipes, recipe_items, shopping_items, reminders, push_devices, health_values, health_requests");
  // Mehr Zeilen, als Supabase auf einmal liefert.
  await source.query("insert into daily_metrics (person_id, day, metric, source, value, time_zone) select $1, date '2020-01-01' + n, 'weight', 'manual', 70.1 + n / 7.0, 'Europe/Berlin' from generate_series(0, 1200) n", [PERSON_A]);
  await source.query("insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone) values ($1, '2026-03-28T23:30:00.123456Z', '2026-03-29T01:30:00Z', 'deep', 'apple', 'Europe/Berlin')", [PERSON_B]);
  await source.query("insert into sync_runs (person_id, accepted_count, rejected_count) values ($1, 4, 0)", [PERSON_B]);
  await source.query("insert into health_values (person_id, metric, source, day, hour, samples, total, minimum, average, maximum, unit, time_zone) values ($1, 'heart_rate', 'apple', '2026-01-15', 24, 3, 200.5, 55, 200.5 / 3, 80.25, 'count/min', 'Europe/Berlin')", [PERSON_A]);
  await source.query("insert into health_requests (person_id, metric, day, answered_at) values ($1, 'vo2max', '2026-01-15', now())", [PERSON_A]);
  await source.query("insert into entries (id, person_id, occurred_at, time_zone, mood, alcohol_drinks, breathing_minutes, note, custom) values ($1, $1, '2026-10-25T00:30:00.123Z', 'Europe/Berlin', 4, 0.5, 5, 'Zeile 1\nZeile 2', $2)", [PERSON_B, { [PERSON_A]: true }]);
  await source.query("insert into entry_fields (id, person_id, name, type, archived_at) values ($1, $2, 'Sauna', 'boolean', now())", [PERSON_A, PERSON_B]);
  await source.query("insert into weight_profile (person_id, height, age, goal) values ($1, 180, 30, 75.5)", [PERSON_A]);
  await source.query("insert into weight_entries (person_id, day, weight, details) values ($1, '2026-01-15', 80.4, $2)", [PERSON_A, { m: { waist: 90.5 } }]);
  await source.query("insert into settings (person_id, watch) values ($1, 'garmin')", [PERSON_B]);
  await source.query("insert into reminders (person_id, remind_at, time_zone, last_day) values ($1, '21:15', 'Europe/Berlin', '2026-01-14')", [PERSON_B]);
  await source.query("insert into push_devices (person_id, endpoint) values ($1, 'https://web.push.apple.com/erfunden')", [PERSON_B]);
  await source.query("insert into habits (id, person_id, name, weekly_goal, archived_at) values ($1, $2, 'Dehnen', 3, now())", [PERSON_A, PERSON_B]);
  await source.query("insert into habit_checks (person_id, habit_id, day) values ($2, $1, '2026-01-12'), ($2, $1, '2026-01-15')", [PERSON_A, PERSON_B]);
  await source.query("insert into foods (id, person_id, code, name, unit, kcal, saturated_fat, fat) values ($1, $2, '2001234567893', 'Hafermüsli', 'ml', 372.5, 1.25, 6.2)", [PERSON_A, PERSON_B]);
  await source.query("insert into food_log (id, person_id, occurred_at, time_zone, name, amount, kcal, fat) values ($1, $2, '2026-10-25T00:30:00.123Z', 'Europe/Berlin', 'Hafermüsli', 62.5, 372.5, 6.25)", [PERSON_A, PERSON_B]);
  await source.query("insert into nutrition_goals (person_id, kcal, water) values ($1, 2100, 2000)", [PERSON_B]);
  await source.query("insert into recipes (id, person_id, name, portions) values ($1, $2, 'Porridge', 2)", [PERSON_A, PERSON_B]);
  await source.query("insert into recipe_items (recipe_id, person_id, id, position, name, amount, unit, kcal, sugars, carbohydrates) values ($1, $2, $1, 0, 'Hafermilch', 250.5, 'ml', 46.5, 3.25, 6.5), ($1, $2, $2, 1, 'Haferflocken', 80, 'g', null, null, null)", [PERSON_A, PERSON_B]);
  await source.query("update food_log set recipe = 'Porridge', recipe_log = $1", [PERSON_B]);
  await source.query("insert into shopping_items (id, person_id, name, amount, unit, done) values ($1, $2, 'Hafermilch', 125.3, 'ml', true), ($2, $1, 'Äpfel', null, null, false)", [PERSON_A, PERSON_B]);
  await source.query("insert into shares (person_id, metric) values ($1, 'steps')", [PERSON_B]);
  // Mehr Fotos, als auf einmal gelesen werden.
  await source.query("insert into weight_photos (id, person_id, content) select gen_random_uuid(), $1, 'erfunden' || n from generate_series(1, 25) n", [PERSON_A]);
  await source.query("insert into ingest_keys (key_hash, person_id) values ($1, $2)", ["a".repeat(64), PERSON_A]);
  const [fromSource, fromTarget] = [tableFetch(source, SOURCE.key, users), tableFetch(target, TARGET.key, [])];
  vi.stubGlobal("fetch", ((input, init) => (String(input).startsWith(SOURCE.url) ? fromSource : fromTarget)(input, init)) as typeof fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(folder, { recursive: true });
});

const content = async (db: PGlite) => Promise.all(TABLES.map(async ({ name, order }) => (await db.query(`select to_jsonb(t) as row from ${name} t order by ${order}`)).rows));

test("jede Tabelle ist gesichert oder bewusst ausgenommen", async () => {
  const { rows } = await source.query<{ name: string }>("select relname as name from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')");
  expect([...TABLES.map(({ name }) => name), ...NOT_INCLUDED].sort()).toEqual(rows.map(({ name }) => name).sort());
});

test("jede Tabelle wird nach ihrem Hauptschlüssel gelesen, sonst wäre die Reihenfolge nicht eindeutig", async () => {
  for (const { name, order } of TABLES) {
    const { rows } = await source.query<{ columns: string }>(
      "select string_agg(a.attname, ',' order by k.position) as columns from pg_index i, unnest(i.indkey) with ordinality k (number, position), pg_attribute a where i.indrelid = $1::regclass and i.indisprimary and a.attrelid = i.indrelid and a.attnum = k.number",
      [name],
    );
    expect(`${name}: ${order}`).toBe(`${name}: ${rows[0]!.columns}`);
  }
});

test("sichern und in ein leeres Projekt zurückspielen ergibt genau dieselben Daten", async () => {
  const { file, counts } = await backUp(SOURCE, folder);
  expect(counts).toEqual({ daily_metrics: 1201, sleep_segments: 1, health_values: 1, health_requests: 1, sync_runs: 1, entries: 1, entry_fields: 1, weight_profile: 1, weight_entries: 1, settings: 1, reminders: 1, habits: 1, habit_checks: 2, foods: 1, food_log: 1, nutrition_goals: 1, recipes: 1, recipe_items: 2, shopping_items: 2, weight_photos: 25 });
  const result = await restore(TARGET, file);
  expect(result).toMatchObject({ source: SOURCE.url, counts });
  expect(await content(target)).toEqual(await content(source));
});

test("entsteht während der Sicherung eine Gewohnheit mit Haken, lässt sich die Datei trotzdem zurückspielen", async () => {
  const NEW = "00000000-0000-4000-8000-0000000000ff";
  const working = globalThis.fetch;
  vi.stubGlobal("fetch", (async (input, init) => {
    if (String(input).includes("/habit_checks?")) {
      await source.query("insert into habits (id, person_id, name, weekly_goal) values ($1, $2, 'Lesen', 7)", [NEW, PERSON_B]);
      await source.query("insert into habit_checks (person_id, habit_id, day) values ($2, $1, '2026-01-15')", [NEW, PERSON_B]);
    }
    return working(input, init);
  }) as typeof fetch);
  const { file } = await backUp(SOURCE, folder);
  vi.stubGlobal("fetch", working);
  expect((await restore(TARGET, file)).counts).toMatchObject({ habits: 1, habit_checks: 2 });
});

test("entsteht während der Sicherung ein Rezept, lässt sich die Datei trotzdem zurückspielen", async () => {
  const NEW = "00000000-0000-4000-8000-0000000000fe";
  const working = globalThis.fetch;
  vi.stubGlobal("fetch", (async (input, init) => {
    if (String(input).includes("/recipe_items?")) {
      await source.query("insert into recipes (id, person_id, name) values ($1, $2, 'Suppe')", [NEW, PERSON_B]);
      await source.query("insert into recipe_items (recipe_id, person_id, id, position, name, amount) values ($1, $2, $1, 0, 'Linsen', 100)", [NEW, PERSON_B]);
    }
    return working(input, init);
  }) as typeof fetch);
  const { file } = await backUp(SOURCE, folder);
  vi.stubGlobal("fetch", working);
  expect((await restore(TARGET, file)).counts).toMatchObject({ recipes: 1, recipe_items: 2, shopping_items: 2 });
});

test("Freigaben bleiben draußen: Zurückspielen darf keine Rücknahme rückgängig machen", async () => {
  const { file } = await backUp(SOURCE, folder);
  await restore(TARGET, file);
  expect((await target.query("select * from shares")).rows).toEqual([]);
});

test("enthält zu jedem Konto nur Kennung und E-Mail, damit sich Daten wieder zuordnen lassen", async () => {
  const { file } = await backUp(SOURCE, folder);
  expect((await restore(TARGET, file)).accounts).toEqual([{ id: PERSON_A, email: "a@example.test" }, { id: PERSON_B, email: "b@example.test" }]);
});

test("die Datei verrät nichts ohne Passwort", async () => {
  const { file } = await backUp(SOURCE, folder);
  const bytes = readFileSync(file).toString("latin1");
  for (const readable of [PERSON_A, "daily_metrics", "example.test", SOURCE.url, SOURCE.key, SOURCE.password]) expect(bytes).not.toContain(readable);
  await expect(restore({ ...TARGET, password: "falsch, aber lang genug" }, file)).rejects.toThrow("Falsches Passwort oder beschädigte Datei");
});

test("zweimal gesichert ergibt verschiedene Dateien", async () => {
  const [first, second] = [await backUp(SOURCE, folder), await backUp(SOURCE, folder)];
  expect(first.file).not.toBe(second.file);
  // Salz (12 bis 28) und Startwert (28 bis 40) dürfen sich nie wiederholen, sonst ist die Verschlüsselung gebrochen.
  const parts = [first, second].map(({ file }) => readFileSync(file));
  for (const [start, end] of [[12, 28], [28, 40]] as const) expect(parts[0]!.subarray(start, end).equals(parts[1]!.subarray(start, end))).toBe(false);
});

test("jede Veränderung der Datei fällt auf, bevor etwas geschrieben wird", async () => {
  const { file } = await backUp(SOURCE, folder);
  const original = readFileSync(file);
  // Kennung, Salz, Startwert, Prüfwert, Anfang und Ende des Inhalts.
  for (const position of [0, 14, 30, 45, 60, original.length - 1]) {
    const bytes = Buffer.from(original);
    bytes[position] = bytes[position]! ^ 1;
    writeFileSync(file, bytes);
    await expect(restore(TARGET, file)).rejects.toThrow(/beschädigte Datei|keine Sicherung/);
  }
  expect((await target.query("select 1 from daily_metrics")).rows).toEqual([]);
});

test("meldet, wenn beim Zurückspielen Zeilen verloren gehen", async () => {
  const { file } = await backUp(SOURCE, folder);
  const working = globalThis.fetch;
  vi.stubGlobal("fetch", (async (input, init) => (init?.method === "POST" && String(input).includes("sleep_segments") ? new Response(null, { status: 201 }) : working(input, init))) as typeof fetch);
  await expect(restore(TARGET, file)).rejects.toThrow("sleep_segments: 0 Zeilen im Ziel, 1 in der Sicherung");
});

test("das Passwort zu raten ist absichtlich langsam", async () => {
  const { file } = await backUp(SOURCE, folder);
  const start = performance.now();
  await expect(restore({ ...TARGET, password: "falsch, aber lang genug" }, file)).rejects.toThrow("Falsches Passwort");
  expect(performance.now() - start).toBeGreaterThan(50);
});

test("spielt nichts in ein Projekt mit Daten zurück", async () => {
  const { file } = await backUp(SOURCE, folder);
  await target.query("insert into sync_runs (person_id, accepted_count, rejected_count) values ($1, 9, 9)", [PERSON_A]);
  await expect(restore(TARGET, file)).rejects.toThrow("enthält schon Daten");
  expect((await target.query("select 1 from daily_metrics")).rows).toEqual([]);
});

test("ergänzt auf Wunsch nur Fehlendes und überschreibt nichts", async () => {
  const { file } = await backUp(SOURCE, folder);
  await source.exec("delete from daily_metrics where day > '2020-01-10'; update daily_metrics set value = 99 where day = '2020-01-01'");
  await restore({ ...SOURCE }, file, { addMissing: true });
  const { rows } = await source.query("select count(*)::int as n, (select value from daily_metrics where day = '2020-01-01') as newer from daily_metrics");
  expect(rows).toEqual([{ n: 1201, newer: 99 }]);
});

test("schwaches Passwort wird abgelehnt", async () => {
  await expect(backUp({ ...SOURCE, password: "zu kurz" }, folder)).rejects.toThrow("mindestens 16 Zeichen");
});

test("scheitert die Abfrage, bleibt keine halbe Datei liegen und der Schlüssel erscheint nicht im Fehler", async () => {
  const working = globalThis.fetch;
  vi.stubGlobal("fetch", (async (input, init) => (String(input).includes("sync_runs") ? new Response("Wert 70.1", { status: 503 }) : working(input, init))) as typeof fetch);
  const error = await backUp(SOURCE, folder).catch((problem: Error) => problem);
  expect(String(error)).toContain("503");
  expect(String(error)).not.toMatch(/70\.1|geheim/);
  expect(readdirSync(folder)).toEqual([]);
});

test.each([
  ["Zeile gelöscht", "delete from daily_metrics where day = '2020-01-01'"],
  ["Zeile davor eingefügt", `insert into daily_metrics (person_id, day, metric, source, value, time_zone) values ('${PERSON_A}', '2019-01-01', 'weight', 'manual', 70, 'Europe/Berlin')`],
])("ändern sich Daten während der Sicherung, bricht sie ab: %s", async (_, change) => {
  const working = globalThis.fetch;
  vi.stubGlobal("fetch", (async (input, init) => {
    const response = await working(input, init);
    if (String(input).includes("daily_metrics") && String(input).includes("offset=0")) await source.exec(change);
    return response;
  }) as typeof fetch);
  await expect(backUp(SOURCE, folder)).rejects.toThrow("während der Sicherung geändert");
  expect(readdirSync(folder)).toEqual([]);
});

test("eine ältere Sicherung ohne neuere Tabellen lässt sich weiter zurückspielen", async () => {
  // So sah eine Sicherung aus, bevor es Erinnerungen gab.
  const position = TABLES.findIndex(({ name }) => name === "reminders");
  const [reminders] = TABLES.splice(position, 1);
  const { file } = await backUp(SOURCE, folder).finally(() => TABLES.splice(position, 0, reminders!));
  const { counts } = await restore(TARGET, file);
  expect(counts).not.toHaveProperty("reminders");
  expect((await target.query("select 1 from reminders")).rows).toEqual([]);
  expect((await target.query("select 1 from settings")).rows).toHaveLength(1);
});

test("Geräte für Mitteilungen bleiben draußen, jedes wird neu eingeschaltet", async () => {
  const { file } = await backUp(SOURCE, folder);
  await restore(TARGET, file);
  expect((await target.query("select 1 from push_devices")).rows).toEqual([]);
});
