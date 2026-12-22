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
  for (const db of [source, target]) await db.exec("truncate daily_metrics, sleep_segments, sync_runs, ingest_keys");
  // Mehr Zeilen, als Supabase auf einmal liefert.
  await source.query("insert into daily_metrics (person_id, day, metric, source, value, time_zone) select $1, date '2020-01-01' + n, 'weight', 'manual', 70.1 + n / 7.0, 'Europe/Berlin' from generate_series(0, 1200) n", [PERSON_A]);
  await source.query("insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone) values ($1, '2026-03-28T23:30:00.123456Z', '2026-03-29T01:30:00Z', 'deep', 'apple', 'Europe/Berlin')", [PERSON_B]);
  await source.query("insert into sync_runs (person_id, accepted_count, rejected_count) values ($1, 4, 0)", [PERSON_B]);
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

test("sichern und in ein leeres Projekt zurückspielen ergibt genau dieselben Daten", async () => {
  const { file, counts } = await backUp(SOURCE, folder);
  expect(counts).toEqual({ daily_metrics: 1201, sleep_segments: 1, sync_runs: 1 });
  const result = await restore(TARGET, file);
  expect(result).toMatchObject({ source: SOURCE.url, counts });
  expect(await content(target)).toEqual(await content(source));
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
  expect(readFileSync(first.file).equals(readFileSync(second.file))).toBe(false);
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
