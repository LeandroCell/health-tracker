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
    readable: true,
    row: (person_id) => ({ person_id, key_hash: person_id.slice(-1).repeat(64) }),
    change: "created_at = now()", // Das Sperren prüft ein eigener Test.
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

test("ein angemeldetes Konto darf ganze Tabellen nur lesen und löschen, ohne Anmeldung geht nichts", async () => {
  const { rows } = await db.query(`
    select grantee || ' ' || table_name || ' ' || string_agg(privilege_type, ' ' order by privilege_type) as rights
    from information_schema.role_table_grants where table_schema = 'public' and grantee in ('authenticated', 'anon', 'PUBLIC') group by grantee, table_name order by table_name`);
  expect(rows).toEqual(Object.keys(TABLES).sort().map((table) => ({ rights: `authenticated ${table} DELETE SELECT` })));
});

test("jede Funktion ist nur für die gedacht, die sie brauchen", async () => {
  const { rows } = await db.query(`
    select proname as name, has_function_privilege('anon', oid, 'execute') as anon,
      has_function_privilege('authenticated', oid, 'execute') as person, has_function_privilege('service_role', oid, 'execute') as server
    from pg_proc where pronamespace = 'public'::regnamespace order by proname`);
  const person = { anon: false, person: true, server: false };
  const server = { anon: false, person: false, server: true };
  expect(rows).toEqual([
    { name: "current_person", ...person },
    { name: "delete_my_data", ...person },
    { name: "export_my_data", ...person },
    { name: "ingest_person", ...server },
    { name: "save_ingest", ...server },
  ]);
});

test("ein angemeldetes Konto darf nur Schlüssel anlegen und sperren, sonst nichts schreiben", async () => {
  const { rows } = await db.query(`
    select table_name as table, column_name as column, privilege_type as right from information_schema.column_privileges
    where table_schema = 'public' and grantee in ('authenticated', 'anon', 'PUBLIC') and privilege_type <> 'SELECT' order by privilege_type`);
  expect(rows).toEqual([
    { table: "ingest_keys", column: "key_hash", right: "INSERT" },
    { table: "ingest_keys", column: "revoked_at", right: "UPDATE" },
  ]);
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

describe("eigene Schlüssel", () => {
  const NEW_HASH = "c".repeat(64);
  const revoke = "update public.ingest_keys set revoked_at = now() where revoked_at is null";
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);

  test("anlegen: die Person kommt aus der Anmeldung", async () => {
    await as(PERSON_A, "insert into public.ingest_keys (key_hash) values ($1)", [NEW_HASH]);
    const { rows } = await db.query("select person_id, revoked_at, created_at > now() - interval '1 minute' as fresh from public.ingest_keys where key_hash = $1", [NEW_HASH]);
    expect(rows).toEqual([{ person_id: PERSON_A, revoked_at: null, fresh: true }]);
  });

  test("anlegen geht nicht ohne Person, ohne Anmeldung und nicht mit etwas anderem als einer Prüfsumme", async () => {
    const insert = "insert into public.ingest_keys (key_hash) values ($1)";
    const before = await everything("ingest_keys");
    await expect(queryAs(db, "authenticated", { role: "authenticated" }, insert, [NEW_HASH])).rejects.toThrow("row-level security");
    await expect(queryAs(db, "anon", null, insert, [NEW_HASH])).rejects.toThrow("permission denied");
    await expect(as(PERSON_A, insert, [`ht_${"a".repeat(43)}`])).rejects.toThrow("violates check constraint");
    expect(await everything("ingest_keys")).toEqual(before);
  });

  test("sperren trifft nur eigene Schlüssel, auch ohne Einschränkung im Befehl", async () => {
    await as(PERSON_A, revoke);
    const { rows } = await db.query("select person_id, revoked_at is not null as revoked from public.ingest_keys order by person_id");
    expect(rows).toEqual([{ person_id: PERSON_A, revoked: true }, { person_id: PERSON_B, revoked: false }]);
  });

  test("gesperrt bleibt gesperrt, und der Zeitpunkt lässt sich nicht mehr ändern", async () => {
    await as(PERSON_A, revoke);
    const before = await everything("ingest_keys");
    await as(PERSON_A, "update public.ingest_keys set revoked_at = null");
    await as(PERSON_A, "update public.ingest_keys set revoked_at = now() + interval '1 day'");
    expect(await everything("ingest_keys")).toEqual(before);
    await expect(as(PERSON_B, "update public.ingest_keys set revoked_at = null")).rejects.toThrow("row-level security");
  });

  test("der gesperrte Schlüssel gilt für den Empfang sofort nicht mehr", async () => {
    const hash = PERSON_A.slice(-1).repeat(64);
    const personOf = async () => (await queryAs(db, "service_role", null, "select public.ingest_person($1) as person", [hash])).rows;
    expect(await personOf()).toEqual([{ person: PERSON_A }]);
    await as(PERSON_A, revoke);
    expect(await personOf()).toEqual([{ person: null }]);
  });
});

describe("alle eigenen Daten", () => {
  const as = (person: string | null, sql: string) => queryAs(db, "authenticated", person ? signedIn(person) : { role: "authenticated" }, sql);
  const exportOf = async (person: string | null) => (await as(person, "select public.export_my_data() as data")).rows[0] as { data: Record<string, Row[]> };

  test("Herunterladen enthält jede Tabelle, aber nur eigene Zeilen", async () => {
    const { data } = await exportOf(PERSON_A);
    expect(Object.keys(data).sort()).toEqual(Object.keys(TABLES).sort());
    for (const [table, { row }] of Object.entries(TABLES)) {
      const { person_id, ...own } = row(PERSON_A);
      expect(data[table]).toHaveLength(1);
      expect(Object.keys(data[table]![0]!)).toEqual(expect.arrayContaining(Object.keys(own)));
      expect(JSON.stringify(data)).not.toContain(PERSON_B);
      expect(data[table]![0]).not.toHaveProperty("person_id", person_id);
    }
  });

  test("Herunterladen lässt auch bei vielen Zeilen nichts aus", async () => {
    await db.query("insert into public.daily_metrics (person_id, day, metric, source, value, time_zone) select $1, date '2020-01-01' + n, 'steps', 'apple', 100, 'Europe/Berlin' from generate_series(1, 1500) n", [PERSON_A]);
    expect((await exportOf(PERSON_A)).data.daily_metrics).toHaveLength(1501);
  });

  test("Löschen entfernt eigene Zeilen aus jeder Tabelle und lässt die des anderen stehen", async () => {
    const before = Object.fromEntries(await Promise.all(Object.keys(TABLES).map(async (table) => [table, await everything(table)] as const)));
    await as(PERSON_A, "select public.delete_my_data()");
    for (const table of Object.keys(TABLES)) expect(await everything(table)).toEqual((before[table] as Row[]).filter(({ person_id }) => person_id === PERSON_B));
  });

  test("ohne Person ist der Download leer, und Löschen trifft nichts", async () => {
    const before = await Promise.all(Object.keys(TABLES).map(everything));
    expect(Object.values((await exportOf(null)).data)).toEqual(Object.keys(TABLES).map(() => []));
    await as(null, "select public.delete_my_data()");
    expect(await Promise.all(Object.keys(TABLES).map(everything))).toEqual(before);
  });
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
  ] as const)("Schreiben, Ändern und Leeren scheitern %s", async (_, role, claims) => {
    const before = await everything(table);
    const [sql, params] = insertSql(table, row(PERSON_A));
    await expect(queryAs(db, role, claims, sql, params)).rejects.toThrow("permission denied");
    await expect(queryAs(db, role, claims, `update public.${table} set ${change}`)).rejects.toThrow("permission denied");
    if (role === "anon") await expect(queryAs(db, role, claims, `delete from public.${table}`)).rejects.toThrow("permission denied");
    await expect(queryAs(db, role, claims, `truncate public.${table}`)).rejects.toThrow("permission denied");
    expect(await everything(table)).toEqual(before);
  });

  test("Löschen trifft nur eigene Zeilen, auch ohne Einschränkung im Befehl", async () => {
    const before = (await everything(table)) as Row[];
    await queryAs(db, "authenticated", signedIn(PERSON_A), `delete from public.${table}`);
    expect(await everything(table)).toEqual(before.filter(({ person_id }) => person_id === PERSON_B));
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
