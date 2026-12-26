import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { shareable } from "../../freigaben/messwerte";
import { createDatabase, queryAs } from "../support/supabase";

// Erfundene Personen und Werte. Die Datenbank ist echtes Postgres mit den Zugriffsregeln aus den Migrationen.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const signedIn = (sub: string) => ({ sub, role: "authenticated", aal: "aal1" });

let db: PGlite;
const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);
const share = (person: string, metric: string) => as(person, "insert into public.shares (metric) values ($1)", [metric]);
const seen = async (person: string, from = "2026-01-01", to = "2026-01-31") =>
  (await as(person, "select public.shared_values($1, $2) as werte", [from, to])).rows.map((row) => (row as { werte: object[] }).werte)[0];

beforeAll(async () => {
  db = await createDatabase();
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec("truncate public.shares, public.daily_metrics");
  await db.query(`insert into public.daily_metrics (person_id, day, metric, source, value, time_zone)
    select person, '2026-01-15', metric, 'apple', value, 'Europe/Berlin'
    from (values ($1::uuid, 1), ($2::uuid, 2)) p (person, factor), lateral (values ('steps', 1000 * factor), ('resting_hr', 50 + factor)) v (metric, value)`, [PERSON_A, PERSON_B]);
});

test("anfangs ist nichts freigegeben", async () => {
  expect(await seen(PERSON_A)).toEqual([]);
  expect(await seen(PERSON_B)).toEqual([]);
});

test("der andere sieht genau den freigegebenen Messwert, nicht umgekehrt", async () => {
  await share(PERSON_A, "steps");
  expect(await seen(PERSON_B)).toEqual([{ person: PERSON_A, metric: "steps", day: "2026-01-15", source: "apple", value: 1000 }]);
  expect(await seen(PERSON_A)).toEqual([]);
  expect(await seen(PERSON_B, "2026-01-16")).toEqual([]);
  expect(await seen(PERSON_B, "2026-01-01", "2026-01-14")).toEqual([]);
});

test("eine Rücknahme wirkt bei der nächsten Abfrage", async () => {
  await share(PERSON_A, "steps");
  await share(PERSON_A, "resting_hr");
  await as(PERSON_A, "delete from public.shares where metric = 'steps'");
  expect(await seen(PERSON_B)).toMatchObject([{ metric: "resting_hr", value: 51 }]);
});

test("alle anderen Abfragen sehen weiter nur eigene Zeilen, auch nach einem Vergleich in derselben Sitzung", async () => {
  await share(PERSON_A, "steps");
  await seen(PERSON_B);
  expect((await as(PERSON_B, "select distinct person_id from public.daily_metrics")).rows).toEqual([{ person_id: PERSON_B }]);
  expect((await as(PERSON_B, "select person_id from public.shares")).rows).toEqual([]);
  const { rows } = await as(PERSON_B, "select public.export_my_data() as daten");
  expect((rows[0] as { daten: { daily_metrics: { value: number }[]; shares: unknown[] } }).daten).toMatchObject({ daily_metrics: [{ value: 52 }, { value: 2000 }], shares: [] });
  // Dieselbe Transaktion: Der Schalter darf nach der Funktion nicht offen bleiben.
  expect((await as(PERSON_B, "with s as materialized (select count(*) from public.shared_values('2026-01-01', '2026-01-31')) select current_setting('app.shared', true) as offen from s")).rows).not.toEqual([{ offen: "on" }]);
});

test("wer den Schalter der Funktion selbst umlegt, sieht trotzdem nur Freigegebenes und kann nichts ändern", async () => {
  await share(PERSON_A, "steps");
  const open = "with s as materialized (select set_config('app.shared', 'on', true) as an)";
  expect((await as(PERSON_B, `${open} select person_id, metric from s, public.daily_metrics where person_id <> public.current_person()`)).rows)
    .toEqual([{ person_id: PERSON_A, metric: "steps" }]);
  await as(PERSON_B, `${open} delete from public.daily_metrics using s where an = 'on'`);
  await as(PERSON_B, `${open} delete from public.shares using s where an = 'on'`);
  expect((await db.query("select metric, value from public.daily_metrics where person_id = $1 order by metric", [PERSON_A])).rows).toEqual([{ metric: "resting_hr", value: 51 }, { metric: "steps", value: 1000 }]);
  expect((await db.query("select person_id, metric from public.shares")).rows).toEqual([{ person_id: PERSON_A, metric: "steps" }]);
});

test("freigeben kann jeder nur eigene Werte, und nur bekannte", async () => {
  await expect(as(PERSON_B, "insert into public.shares (person_id, metric) values ($1, 'steps')", [PERSON_A])).rejects.toThrow("permission denied");
  await share(PERSON_A, "steps");
  await expect(as(PERSON_A, "update public.shares set metric = 'resting_hr'")).rejects.toThrow("permission denied");
  await expect(share(PERSON_A, "steps")).rejects.toMatchObject({ code: "23505" });
  // Das Gewicht aus der App steht mit Notizen in einer eigenen Tabelle, deshalb gibt es dafür noch keine Freigabe.
  await expect(share(PERSON_A, "weight")).rejects.toThrow("violates check constraint");
  await expect(share(PERSON_A, "note")).rejects.toThrow("violates check constraint");
});

test("ohne Anmeldung gibt es nichts, auch nichts Freigegebenes", async () => {
  await share(PERSON_A, "steps");
  const read = "select * from public.shared_values('2026-01-01', '2026-01-31')";
  await expect(queryAs(db, "anon", null, read)).rejects.toThrow("permission denied");
  expect((await queryAs(db, "authenticated", { role: "authenticated" }, read)).rows).toEqual([{ shared_values: [] }]);
});

test("viele Tage kommen vollständig an: Die Antwort ist eine einzige Zeile", async () => {
  await db.query("insert into public.daily_metrics (person_id, day, metric, source, value, time_zone) select $1, date '2020-01-01' + n, 'steps', 'apple', 1, 'Europe/Berlin' from generate_series(1, 1500) n", [PERSON_A]);
  await share(PERSON_A, "steps");
  expect(await seen(PERSON_B, "2020-01-01", "2024-12-31")).toHaveLength(1500);
});

test("App und Datenbank kennen dieselben Messwerte: alle Tageswerte außer dem Gewicht", async () => {
  const { rows } = await db.query<{ rule: string }>("select pg_get_constraintdef(oid) as rule from pg_constraint where contype = 'c' and conrelid in ('public.daily_metrics'::regclass, 'public.shares'::regclass) and pg_get_constraintdef(oid) like '%metric%' order by conrelid = 'public.shares'::regclass");
  expect(rows).toHaveLength(2);
  const [daily, shares] = rows.map(({ rule }) => [...rule.matchAll(/'([a-z_]+)'/g)].map(([, name]) => name).sort());
  expect(shares).toEqual(Object.keys(shareable).sort());
  expect(daily).toEqual([...shares!, "weight"].sort());
});

test("alles löschen nimmt auch die Freigaben mit, aber nur die eigenen", async () => {
  await share(PERSON_A, "steps");
  await share(PERSON_B, "resting_hr");
  await as(PERSON_A, "select public.delete_my_data()");
  expect((await db.query("select person_id from public.shares")).rows).toEqual([{ person_id: PERSON_B }]);
});
