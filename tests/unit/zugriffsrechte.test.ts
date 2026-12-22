import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createDatabase, queryAs } from "../support/supabase";

// Erfundene Personen und Werte, nur für diese Tests.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const signedIn = (sub: string) => ({ sub, role: "authenticated", aal: "aal1" });

type Row = Record<string, unknown>;

/** Für jede Tabelle eine gültige Zeile und eine Änderung. Neue Tabellen müssen hier stehen, sonst scheitert der erste Test. */
const TABLES: Record<string, { readable: boolean; row: (person: string) => Row; change: string }> = {
  daily_metrics: {
    readable: true,
    row: (person_id) => ({ person_id, day: "2026-01-15", metric: "steps", source: "apple", value: 100, time_zone: "Europe/Berlin" }),
    change: "value = 1",
  },
  ingest_keys: {
    readable: false,
    row: (person_id) => ({ person_id, key_hash: person_id.slice(-1).repeat(64) }),
    change: "revoked_at = now()",
  },
  sleep_segments: {
    readable: true,
    row: (person_id) => ({ person_id, start_at: "2026-01-14T22:00:00Z", end_at: "2026-01-14T23:00:00Z", phase: "deep", source: "apple", time_zone: "Europe/Berlin" }),
    change: "phase = 'rem'",
  },
  sync_runs: {
    readable: true,
    row: (person_id) => ({ person_id, accepted_count: 1, rejected_count: 0 }),
    change: "accepted_count = 9",
  },
};

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

afterAll(() => db.close());

function insertSql(table: string, row: Row): [sql: string, params: unknown[]] {
  const places = Object.keys(row).map((_, index) => `$${index + 1}`);
  return [`insert into public.${table} (${Object.keys(row).join(", ")}) values (${places.join(", ")})`, Object.values(row)];
}

const everything = async (table: string) => (await db.query(`select * from public.${table} order by person_id`)).rows;

beforeEach(async () => {
  await db.exec(`truncate ${Object.keys(TABLES).join(", ")}`);
  for (const [table, { row }] of Object.entries(TABLES)) {
    for (const person of [PERSON_A, PERSON_B]) await db.query(...insertSql(table, row(person)));
  }
});

test("jede Tabelle ist hier erfasst und hat Zugriffsregeln eingeschaltet", async () => {
  const { rows } = await db.query("select relname as name, relrowsecurity as rules from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') order by relname");
  expect(rows).toEqual(Object.keys(TABLES).sort().map((name) => ({ name, rules: true })));
});

test("es gibt keine Sichten, die Zugriffsregeln umgehen könnten", async () => {
  const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm', 'f')");
  expect(rows).toEqual([]);
});

test("der Server hat nur die Rechte, die er braucht", async () => {
  const { rows } = await db.query<{ table: string; rights: string }>(`
    select table_name as table, string_agg(privilege_type, ' ' order by privilege_type) as rights
    from information_schema.role_table_grants where table_schema = 'public' and grantee = 'service_role' group by table_name`);
  expect(Object.fromEntries(rows.map(({ table, rights }) => [table, rights]))).toEqual({
    daily_metrics: "INSERT SELECT UPDATE",
    ingest_keys: "SELECT",
    sleep_segments: "INSERT SELECT UPDATE",
    sync_runs: "INSERT SELECT",
  });
});

test("keine Funktion läuft mit den Rechten ihres Besitzers", async () => {
  const { rows } = await db.query("select proname from pg_proc where pronamespace = 'public'::regnamespace and prosecdef");
  expect(rows).toEqual([]);
});

test("wer die angemeldete Person ist, darf nur ein angemeldetes Konto abfragen", async () => {
  const { rows } = await db.query(`
    select proconfig as config, has_function_privilege('authenticated', oid, 'execute') as authenticated,
      has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('service_role', oid, 'execute') as server
    from pg_proc where oid = 'public.current_person()'::regprocedure`);
  expect(rows).toEqual([{ config: ['search_path=""'], authenticated: true, anon: false, server: false }]);
});

describe.each(Object.entries(TABLES))("%s", (table, { readable, row, change }) => {
  const read = `select * from public.${table}`;

  test(readable ? "eigene Zeilen sind lesbar, fremde nicht" : "auch eigene Zeilen sind nicht lesbar", async () => {
    const own = queryAs(db, "authenticated", signedIn(PERSON_A), read);
    if (!readable) return expect(own).rejects.toThrow("permission denied");
    expect((await own).rows).toMatchObject([{ person_id: PERSON_A }]);
  });

  test("gezielte Suche nach der anderen Person findet nichts", async () => {
    const foreign = queryAs(db, "authenticated", signedIn(PERSON_A), `${read} where person_id = $1`, [PERSON_B]);
    if (!readable) return expect(foreign).rejects.toThrow("permission denied");
    expect((await foreign).rows).toEqual([]);
  });

  test.each([
    ["ohne Person", { role: "authenticated", aal: "aal1" }],
    ["ganz ohne Angaben", null],
  ])("keine Daten: %s", async (_, claims) => {
    const attempt = queryAs(db, "authenticated", claims, read);
    if (!readable) return expect(attempt).rejects.toThrow("permission denied");
    expect((await attempt).rows).toEqual([]);
  });

  test("ohne Anmeldung nicht lesbar", async () => {
    await expect(queryAs(db, "anon", null, read)).rejects.toThrow("permission denied");
  });

  test.each([
    ["ohne Anmeldung", "anon", null],
    ["mit eigenem Konto", "authenticated", signedIn(PERSON_A)],
    ["mit dem Konto des anderen", "authenticated", signedIn(PERSON_B)],
  ] as const)("Schreiben, Ändern und Löschen scheitern %s", async (_, role, claims) => {
    const before = await everything(table);
    const [sql, params] = insertSql(table, row(PERSON_A));
    await expect(queryAs(db, role, claims, sql, params)).rejects.toThrow("permission denied");
    await expect(queryAs(db, role, claims, `update public.${table} set ${change}`)).rejects.toThrow("permission denied");
    await expect(queryAs(db, role, claims, `delete from public.${table}`)).rejects.toThrow("permission denied");
    await expect(queryAs(db, role, claims, `truncate public.${table}`)).rejects.toThrow("permission denied");
    expect(await everything(table)).toEqual(before);
  });
});

test.each([
  ["Ende vor Beginn", { end_at: "2026-01-14T21:00:00Z" }],
  ["Ende gleich Beginn", { end_at: "2026-01-14T22:00:00Z" }],
  ["unbekannte Phase", { phase: "nap" }],
  ["unbekannte Quelle", { source: "fitbit" }],
])("Schlafphase wird abgelehnt: %s", async (_, wrong) => {
  await db.exec("truncate sleep_segments");
  await expect(db.query(...insertSql("sleep_segments", { ...TABLES.sleep_segments!.row(PERSON_A), ...wrong }))).rejects.toThrow("violates check constraint");
});

test("dieselbe Schlafphase kann nicht doppelt entstehen", async () => {
  await expect(db.query(...insertSql("sleep_segments", TABLES.sleep_segments!.row(PERSON_A)))).rejects.toThrow("duplicate key");
});
