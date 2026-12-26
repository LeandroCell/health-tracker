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
  entries: {
    readable: true,
    row: (person_id) => ({ person_id, id: person_id, occurred_at: "2026-01-15T07:00:00Z", time_zone: "Europe/Berlin", mood: 4, note: "erfunden" }),
    change: "created_at = now()", // Das Ändern eigener Einträge prüft ein eigener Test.
  },
  entry_fields: {
    readable: true,
    row: (person_id) => ({ person_id, id: person_id, name: "Sauna", type: "boolean" }),
    change: "name = 'x'",
  },
  food_log: {
    readable: true,
    row: (person_id) => ({ person_id, id: person_id, occurred_at: "2026-01-15T07:00:00Z", time_zone: "Europe/Berlin", name: "Hafermüsli", amount: 60, kcal: 372.5 }),
    change: "name = 'x'", // Das Ändern von Menge und Zeit prüft ein eigener Test.
  },
  workouts: {
    readable: true,
    row: (person_id) => ({
      person_id, id: person_id, started_at: "2026-01-15T17:00:00Z", time_zone: "Europe/Berlin", seconds: 3600, name: "Oberkörper A", program: "gym", goal: "build", kcal: 310,
      sets: JSON.stringify([{ exercise: "bankdruecken", set: 1, reps: 8, weight: 60 }]),
    }),
    change: "name = 'x'",
  },
  nutrition_goals: {
    readable: true,
    row: (person_id) => ({ person_id, kcal: 2100, water: 2000 }),
    change: "person_id = person_id", // Das Ändern eigener Ziele prüft ein eigener Test.
  },
  foods: {
    readable: true,
    // Beide Personen haben dieselbe Nummer. Das ist erlaubt.
    row: (person_id) => ({ person_id, id: person_id, code: "2001234567893", name: "Hafermüsli", kcal: 372.5 }),
    change: "created_at = now()", // Das Ändern eigener Produkte prüft ein eigener Test.
  },
  recipes: {
    readable: true,
    row: (person_id) => ({ person_id, id: person_id, name: "Porridge", portions: 2 }),
    change: "created_at = now()", // Das Ändern eigener Rezepte prüft ein eigener Test.
  },
  recipe_items: { // nach recipes, darauf verweist jede Zutat
    readable: true,
    row: (person_id) => ({ person_id, recipe_id: person_id, id: person_id, position: 0, name: "Haferflocken", amount: 80, kcal: 372.5 }),
    change: "name = 'x'",
  },
  shopping_items: {
    readable: true,
    row: (person_id) => ({ person_id, id: person_id, name: "Milch" }),
    change: "name = 'x'", // Das Abhaken prüft ein eigener Test.
  },
  habits: {
    readable: true,
    row: (person_id) => ({ person_id, id: person_id, name: "Dehnen", weekly_goal: 3 }),
    change: "created_at = now()", // Das Ändern eigener Gewohnheiten prüft gewohnheiten/tabellen.test.ts.
  },
  habit_checks: { // nach habits, darauf verweist jeder Haken
    readable: true,
    row: (person_id) => ({ person_id, habit_id: person_id, day: "2026-01-15" }),
    change: "day = '2026-01-16'",
  },
  ingest_keys: {
    readable: true,
    row: (person_id) => ({ person_id, key_hash: person_id.slice(-1).repeat(64) }),
    change: "created_at = now()", // Das Sperren prüft ein eigener Test.
  },
  push_devices: {
    readable: true,
    row: (person_id) => ({ person_id, endpoint: `https://web.push.apple.com/${person_id}` }),
    change: "created_at = now()",
  },
  read_keys: {
    readable: true,
    row: (person_id) => ({ person_id, key_hash: person_id.slice(-1).repeat(64) }),
    change: "last_read_at = now()", // Das Sperren prüft ein eigener Test.
  },
  reminders: {
    readable: true,
    row: (person_id) => ({ person_id, remind_at: "20:00", time_zone: "Europe/Berlin" }),
    change: "last_day = '2026-01-15'", // Uhrzeit und Zeitzone ändern prüft ein eigener Test.
  },
  health_requests: {
    readable: true,
    row: (person_id) => ({ person_id, metric: "vo2max", day: "2026-01-15" }),
    change: "answered_at = now()",
  },
  health_values: {
    readable: true,
    row: (person_id) => ({ person_id, metric: "heart_rate", source: "apple", day: "2026-01-15", hour: 24, samples: 1, total: 60, minimum: 60, average: 60, maximum: 60, unit: "count/min", time_zone: "Europe/Berlin" }),
    change: "average = 1",
  },
  settings: {
    readable: true,
    row: (person_id) => ({ person_id, watch: "garmin" }),
    change: "person_id = person_id", // Das Ändern der eigenen Uhr prüft ein eigener Test.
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
  weight_entries: {
    readable: true,
    row: (person_id) => ({ person_id, day: "2026-01-15", weight: 80.4, note: "erfunden", details: "{}" }),
    change: "person_id = person_id", // Das Ändern eigener Messungen prüft ein eigener Test.
  },
  weight_photos: {
    readable: true,
    row: (person_id) => ({ person_id, id: person_id, content: "verschlüsselt" }),
    change: "content = 'x'",
  },
  weight_profile: {
    readable: true,
    row: (person_id) => ({ person_id, height: 180, age: 30, goal: 75 }),
    change: "person_id = person_id",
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
    entries: "INSERT SELECT",
    entry_fields: "INSERT SELECT",
    food_log: "INSERT SELECT",
    foods: "INSERT SELECT",
    habit_checks: "INSERT SELECT",
    habits: "INSERT SELECT",
    health_requests: "INSERT SELECT UPDATE",
    health_values: "DELETE INSERT SELECT",
    ingest_keys: "SELECT",
    nutrition_goals: "INSERT SELECT",
    push_devices: "DELETE SELECT",
    read_keys: "SELECT",
    recipe_items: "INSERT SELECT",
    recipes: "INSERT SELECT",
    reminders: "INSERT SELECT",
    settings: "INSERT SELECT",
    shopping_items: "INSERT SELECT",
    sleep_segments: "DELETE INSERT SELECT UPDATE",
    sync_runs: "INSERT SELECT",
    weight_entries: "INSERT SELECT",
    weight_photos: "INSERT SELECT",
    weight_profile: "INSERT SELECT",
    workouts: "INSERT SELECT",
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
    { name: "ask_health_values", ...server },
    { name: "current_person", ...person },
    { name: "delete_my_data", ...person },
    { name: "export_my_data", ...person },
    { name: "forget_push_devices", ...server },
    { name: "ingest_person", ...server },
    { name: "my_habits", ...person },
    { name: "read_values", ...server },
    { name: "save_health_values", ...server },
    { name: "save_ingest", ...server },
    { name: "save_recipe", ...person },
    { name: "take_due_reminders", ...server },
  ]);
});

test("ein angemeldetes Konto darf nur diese Spalten schreiben, nie die Person", async () => {
  const { rows } = await db.query(`
    select grantee || ' ' || table_name || ' ' || privilege_type as right, string_agg(column_name, ' ' order by column_name) as columns from information_schema.column_privileges
    where table_schema = 'public' and grantee in ('authenticated', 'anon', 'PUBLIC') and privilege_type <> 'SELECT' group by 1 order by 1`);
  const entry = "alcohol_drinks breathing_minutes caffeine_mg custom energy";
  const food = "brand carbohydrates code fat fiber kcal name protein salt saturated_fat sugars unit";
  expect(rows).toEqual([
    { right: "authenticated entries INSERT", columns: `${entry} id meditation_minutes mood note occurred_at stress time_zone` },
    { right: "authenticated entries UPDATE", columns: `${entry} meditation_minutes mood note occurred_at stress time_zone` },
    { right: "authenticated entry_fields INSERT", columns: "id name type" },
    { right: "authenticated entry_fields UPDATE", columns: "archived_at" },
    { right: "authenticated food_log INSERT", columns: "amount carbohydrates fat fiber id kcal name occurred_at protein recipe recipe_log salt saturated_fat sugars time_zone unit water" },
    { right: "authenticated food_log UPDATE", columns: "amount occurred_at time_zone" },
    { right: "authenticated foods INSERT", columns: food.replace("fiber", "fiber id") },
    { right: "authenticated foods UPDATE", columns: food },
    { right: "authenticated habit_checks INSERT", columns: "day habit_id" },
    { right: "authenticated habits INSERT", columns: "id name symbol weekly_goal" },
    { right: "authenticated habits UPDATE", columns: "archived_at name symbol weekly_goal" },
    { right: "authenticated ingest_keys INSERT", columns: "key_hash" },
    { right: "authenticated ingest_keys UPDATE", columns: "revoked_at" },
    { right: "authenticated nutrition_goals INSERT", columns: "carbohydrates fat kcal protein water" },
    { right: "authenticated nutrition_goals UPDATE", columns: "carbohydrates fat kcal protein water" },
    { right: "authenticated push_devices INSERT", columns: "endpoint" },
    { right: "authenticated read_keys INSERT", columns: "key_hash" },
    { right: "authenticated read_keys UPDATE", columns: "revoked_at" },
    { right: "authenticated recipe_items INSERT", columns: "amount carbohydrates fat fiber id kcal name position protein recipe_id salt saturated_fat sugars unit" },
    { right: "authenticated recipes INSERT", columns: "id name portions" },
    { right: "authenticated recipes UPDATE", columns: "name portions" },
    { right: "authenticated reminders INSERT", columns: "remind_at time_zone" },
    { right: "authenticated reminders UPDATE", columns: "remind_at time_zone" },
    { right: "authenticated settings INSERT", columns: "watch" },
    { right: "authenticated settings UPDATE", columns: "watch" },
    { right: "authenticated shopping_items INSERT", columns: "amount id name unit" },
    { right: "authenticated shopping_items UPDATE", columns: "done" },
    { right: "authenticated weight_entries INSERT", columns: "day details note weight" },
    { right: "authenticated weight_entries UPDATE", columns: "day details note weight" },
    { right: "authenticated weight_photos INSERT", columns: "content id" },
    { right: "authenticated weight_profile INSERT", columns: "age goal goal_is_normal height" },
    { right: "authenticated weight_profile UPDATE", columns: "age goal goal_is_normal height" },
    { right: "authenticated workouts INSERT", columns: "goal id kcal name program seconds sets started_at time_zone" },
  ]);
});

test("der Server darf an Leseschlüsseln nur den Abruf vermerken", async () => {
  const { rows } = await db.query(`
    select string_agg(column_name, ' ' order by column_name) as columns from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'read_keys' and grantee = 'service_role' and privilege_type <> 'SELECT'`);
  expect(rows).toEqual([{ columns: "last_read_at window_count window_start" }]);
});

test("der Server darf an Erinnerungen nur den Tag vermerken", async () => {
  const { rows } = await db.query(`
    select string_agg(column_name, ' ' order by column_name) as columns from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'reminders' and grantee = 'service_role' and privilege_type = 'UPDATE'`);
  expect(rows).toEqual([{ columns: "last_day" }]);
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

describe.each(["ingest_keys", "read_keys"])("eigene Schlüssel: %s", (table) => {
  const NEW_HASH = "c".repeat(64);
  const revoke = `update public.${table} set revoked_at = now() where revoked_at is null`;
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);

  test("anlegen: die Person kommt aus der Anmeldung", async () => {
    await as(PERSON_A, `insert into public.${table} (key_hash) values ($1)`, [NEW_HASH]);
    const { rows } = await db.query(`select person_id, revoked_at, created_at > now() - interval '1 minute' as fresh from public.${table} where key_hash = $1`, [NEW_HASH]);
    expect(rows).toEqual([{ person_id: PERSON_A, revoked_at: null, fresh: true }]);
  });

  test("anlegen geht nicht ohne Person, ohne Anmeldung und nicht mit etwas anderem als einer Prüfsumme", async () => {
    const insert = `insert into public.${table} (key_hash) values ($1)`;
    const before = await everything(table);
    await expect(queryAs(db, "authenticated", { role: "authenticated" }, insert, [NEW_HASH])).rejects.toThrow("row-level security");
    await expect(queryAs(db, "anon", null, insert, [NEW_HASH])).rejects.toThrow("permission denied");
    await expect(as(PERSON_A, insert, [`ht_${"a".repeat(43)}`])).rejects.toThrow("violates check constraint");
    expect(await everything(table)).toEqual(before);
  });

  test("sperren trifft nur eigene Schlüssel, auch ohne Einschränkung im Befehl", async () => {
    await as(PERSON_A, revoke);
    const { rows } = await db.query(`select person_id, revoked_at is not null as revoked from public.${table} order by person_id`);
    expect(rows).toEqual([{ person_id: PERSON_A, revoked: true }, { person_id: PERSON_B, revoked: false }]);
  });

  test("gesperrt bleibt gesperrt, und der Zeitpunkt lässt sich nicht mehr ändern", async () => {
    await as(PERSON_A, revoke);
    const before = await everything(table);
    await as(PERSON_A, `update public.${table} set revoked_at = null`);
    await as(PERSON_A, `update public.${table} set revoked_at = now() + interval '1 day'`);
    expect(await everything(table)).toEqual(before);
    await expect(as(PERSON_B, `update public.${table} set revoked_at = null`)).rejects.toThrow("row-level security");
  });
});

test("der gesperrte Schlüssel gilt für den Empfang sofort nicht mehr", async () => {
  const hash = PERSON_A.slice(-1).repeat(64);
  const personOf = async () => (await queryAs(db, "service_role", null, "select public.ingest_person($1) as person", [hash])).rows;
  expect(await personOf()).toEqual([{ person: PERSON_A }]);
  await queryAs(db, "authenticated", signedIn(PERSON_A), "update public.ingest_keys set revoked_at = now() where revoked_at is null");
  expect(await personOf()).toEqual([{ person: null }]);
});

describe("eigene Einträge im Tagebuch", () => {
  const NEW_ID = "00000000-0000-4000-8000-0000000000ff";
  const insert = "insert into public.entries (id, occurred_at, time_zone, mood) values ($1, '2026-01-16T07:00:00Z', 'Europe/Berlin', 3)";
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);

  test("anlegen: die Person kommt aus der Anmeldung, bei Einträgen und Feldern", async () => {
    await as(PERSON_A, insert, [NEW_ID]);
    await as(PERSON_A, "insert into public.entry_fields (id, name, type) values ($1, 'Sauna', 'boolean')", [NEW_ID]);
    for (const table of ["entries", "entry_fields"]) {
      expect((await db.query(`select person_id from public.${table} where id = $1`, [NEW_ID])).rows).toEqual([{ person_id: PERSON_A }]);
    }
  });

  test("anlegen geht nicht ohne Person und nicht ohne Anmeldung", async () => {
    await expect(queryAs(db, "authenticated", { role: "authenticated" }, insert, [NEW_ID])).rejects.toThrow("row-level security");
    await expect(queryAs(db, "anon", null, insert, [NEW_ID])).rejects.toThrow("permission denied");
  });

  test("ändern und entfernen trifft nur eigene Zeilen, auch ohne Einschränkung im Befehl", async () => {
    await as(PERSON_A, "update public.entries set mood = 1");
    await as(PERSON_A, "update public.entry_fields set archived_at = now()");
    expect((await db.query("select person_id, mood from public.entries order by person_id")).rows).toEqual([{ person_id: PERSON_A, mood: 1 }, { person_id: PERSON_B, mood: 4 }]);
    expect((await db.query("select archived_at is not null as archived from public.entry_fields order by person_id")).rows).toEqual([{ archived: true }, { archived: false }]);
  });

  test("die Kennung eines fremden Eintrags überschreibt ihn nicht", async () => {
    const before = await everything("entries");
    await expect(as(PERSON_A, insert, [PERSON_B])).rejects.toThrow("duplicate key");
    expect((await as(PERSON_A, "update public.entries set mood = 1 where id = $1 returning id", [PERSON_B])).rows).toEqual([]);
    expect(await everything("entries")).toEqual(before);
  });

  test.each([
    ["Stimmung 0", { mood: 0 }], ["Stimmung 6", { mood: 6 }], ["Energie 6", { energy: 6 }], ["Stress 0", { stress: 0 }],
    ["Koffein unter 0", { caffeine_mg: -1 }], ["zu viel Koffein", { caffeine_mg: 2001 }], ["Alkohol unter 0", { alcohol_drinks: -1 }], ["zu viel Alkohol", { alcohol_drinks: 51 }],
    ["keine Minute geatmet", { breathing_minutes: 0 }], ["zu lange geatmet", { breathing_minutes: 241 }], ["keine Minute meditiert", { meditation_minutes: 0 }], ["zu lange meditiert", { meditation_minutes: 241 }],
    ["leere Notiz", { note: "" }], ["zu lange Notiz", { note: "x".repeat(2001) }], ["eigene Felder als Liste", { custom: "[1]" }], ["zu viele eigene Felder", { custom: JSON.stringify({ x: "x".repeat(5000) }) }],
    ["ohne jeden Wert", { mood: null, note: null }], ["vor dem Jahr 2000", { occurred_at: "1999-12-31T00:00:00Z" }],
  ])("Eintrag wird abgelehnt: %s", async (_, wrong) => {
    await expect(db.query(...insertSql("entries", { ...TABLES.entries!.row(PERSON_A), id: NEW_ID, ...wrong }))).rejects.toThrow("violates check constraint");
  });

  test.each(["breathing_minutes", "meditation_minutes"])("ein Eintrag darf nur aus Minuten bestehen: %s", async (column) => {
    await as(PERSON_A, `insert into public.entries (id, occurred_at, time_zone, ${column}) values ($1, '2026-01-16T07:00:00Z', 'Europe/Berlin', 5)`, [NEW_ID]);
    expect((await db.query(`select person_id, ${column} as minutes from public.entries where id = $1`, [NEW_ID])).rows).toEqual([{ person_id: PERSON_A, minutes: 5 }]);
  });
});

describe("eigene Uhr", () => {
  const as = (person: string, sql: string) => queryAs(db, "authenticated", signedIn(person), sql);

  test("anlegen: die Person kommt aus der Anmeldung, und es bleibt bei einer Zeile", async () => {
    await db.exec("truncate settings");
    await as(PERSON_A, "insert into public.settings (watch) values ('apple')");
    expect(await everything("settings")).toEqual([{ person_id: PERSON_A, watch: "apple" }]);
    await expect(as(PERSON_A, "insert into public.settings (watch) values ('garmin')")).rejects.toThrow("duplicate key");
  });

  test("anlegen geht nicht ohne Person", async () => {
    await expect(queryAs(db, "authenticated", { role: "authenticated" }, "insert into public.settings (watch) values ('apple')")).rejects.toThrow("row-level security");
  });

  test("ändern trifft nur die eigene Zeile, und nur bekannte Uhren gelten", async () => {
    await as(PERSON_A, "update public.settings set watch = 'apple'");
    const changed = await everything("settings");
    expect(changed).toEqual([{ person_id: PERSON_A, watch: "apple" }, { person_id: PERSON_B, watch: "garmin" }]);
    await expect(as(PERSON_A, "update public.settings set watch = 'sonnenuhr'")).rejects.toThrow("violates check constraint");
    expect(await everything("settings")).toEqual(changed);
  });
});

describe("eigene Erinnerung und Geräte", () => {
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);

  test("anlegen: die Person kommt aus der Anmeldung, und es bleibt bei einer Erinnerung", async () => {
    await db.exec("truncate reminders, push_devices");
    await as(PERSON_A, "insert into public.reminders (remind_at, time_zone) values ('21:15', 'Europe/Berlin')");
    await as(PERSON_A, "insert into public.push_devices (endpoint) values ('https://web.push.apple.com/neu')");
    expect(await everything("reminders")).toEqual([{ person_id: PERSON_A, remind_at: "21:15:00", time_zone: "Europe/Berlin", last_day: null }]);
    expect(await everything("push_devices")).toMatchObject([{ person_id: PERSON_A, endpoint: "https://web.push.apple.com/neu" }]);
    await expect(as(PERSON_A, "insert into public.reminders (remind_at, time_zone) values ('20:00', 'Europe/Berlin')")).rejects.toThrow("duplicate key");
  });

  test("anlegen geht nicht ohne Person", async () => {
    const nobody = (sql: string) => queryAs(db, "authenticated", { role: "authenticated" }, sql);
    await expect(nobody("insert into public.reminders (remind_at, time_zone) values ('20:00', 'Europe/Berlin')")).rejects.toThrow(/row-level security|null value/);
    await expect(nobody("insert into public.push_devices (endpoint) values ('https://web.push.apple.com/neu')")).rejects.toThrow(/row-level security|null value/);
  });

  test("ändern trifft nur die eigene Erinnerung", async () => {
    await as(PERSON_A, "update public.reminders set remind_at = '07:30', time_zone = 'America/New_York'");
    expect(await everything("reminders")).toMatchObject([
      { person_id: PERSON_A, remind_at: "07:30:00", time_zone: "America/New_York" },
      { person_id: PERSON_B, remind_at: "20:00:00", time_zone: "Europe/Berlin" },
    ]);
  });

  test("ein Gerät gehört nie zu zwei Konten", async () => {
    const before = await everything("push_devices");
    await expect(as(PERSON_A, "insert into public.push_devices (endpoint) values ($1)", [`https://web.push.apple.com/${PERSON_B}`])).rejects.toThrow("duplicate key");
    expect(await everything("push_devices")).toEqual(before);
  });
});

describe("Gewicht und Fotos", () => {
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);

  test("anlegen: die Person kommt aus der Anmeldung", async () => {
    await db.exec("truncate weight_profile, weight_entries, weight_photos");
    await as(PERSON_A, "insert into public.weight_profile (height, age, goal) values (180, 30, 75)");
    await as(PERSON_A, "insert into public.weight_entries (day, weight) values ('2026-01-16', 80)");
    await as(PERSON_A, "insert into public.weight_photos (id, content) values ($1, 'x')", [PERSON_A]);
    for (const table of ["weight_profile", "weight_entries", "weight_photos"]) {
      expect((await db.query(`select person_id from public.${table}`)).rows).toEqual([{ person_id: PERSON_A }]);
    }
  });

  test("beide können am selben Tag messen, ändern trifft nur eigene Zeilen", async () => {
    await as(PERSON_A, "update public.weight_entries set weight = 70");
    await as(PERSON_A, "update public.weight_profile set height = 170");
    expect((await db.query("select weight from public.weight_entries order by person_id")).rows).toEqual([{ weight: 70 }, { weight: 80.4 }]);
    expect((await db.query("select height from public.weight_profile order by person_id")).rows).toEqual([{ height: 170 }, { height: 180 }]);
  });

  test("die Kennung eines fremden Fotos überschreibt es nicht", async () => {
    const before = await everything("weight_photos");
    await expect(as(PERSON_A, "insert into public.weight_photos (id, content) values ($1, 'x')", [PERSON_B])).rejects.toThrow("duplicate key");
    expect(await everything("weight_photos")).toEqual(before);
  });
});

describe("Trainings", () => {
  const NEW_ID = "00000000-0000-4000-8000-0000000000fc";
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);
  const row = (change: Row = {}): Row => ({ ...TABLES.workouts!.row(PERSON_A), id: NEW_ID, ...change });
  const add = (change: Row = {}) => {
    const own = row(change);
    delete own.person_id;
    return as(PERSON_A, ...insertSql("workouts", own));
  };

  test("anlegen und löschen geht nur bei eigenen Zeilen, ändern gar nicht", async () => {
    await add();
    expect((await db.query("select person_id from public.workouts where id = $1", [NEW_ID])).rows).toEqual([{ person_id: PERSON_A }]);
    await expect(as(PERSON_A, "update public.workouts set seconds = 1")).rejects.toThrow("permission denied");
    await as(PERSON_A, "delete from public.workouts");
    expect((await db.query("select person_id from public.workouts")).rows).toEqual([{ person_id: PERSON_B }]);
  });

  test("die Person lässt sich nicht mitschicken, dieselbe Kennung legt nichts doppelt an", async () => {
    const before = await everything("workouts");
    await expect(as(PERSON_A, ...insertSql("workouts", row({ person_id: PERSON_B })))).rejects.toThrow("permission denied");
    await expect(add({ id: PERSON_A })).rejects.toThrow("duplicate key");
    await expect(add({ id: PERSON_B })).rejects.toThrow("duplicate key");
    expect(await everything("workouts")).toEqual(before);
  });

  test("Grenzen: Erlaubtes geht, alles daneben nicht", async () => {
    const sets = (count: number) => JSON.stringify(Array.from({ length: count }, (_, index) => ({ exercise: "x", set: index + 1, reps: 1 })));
    for (const change of [{ seconds: 1 }, { seconds: 43200 }, { kcal: null }, { kcal: 0 }, { kcal: 5000 }, { goal: "lose" }, { name: "x".repeat(60) }, { sets: sets(100) }]) {
      await add(change);
      await as(PERSON_A, "delete from public.workouts where id = $1", [NEW_ID]);
    }
    for (const change of [
      { seconds: 0 }, { seconds: 43201 }, { kcal: -1 }, { kcal: 5001 }, { goal: "x" }, { name: "" }, { name: "x".repeat(61) }, { program: "Gym 1" }, { time_zone: "Mond/Krater" },
      { started_at: "1999-12-31T00:00:00Z" }, { sets: "[]" }, { sets: "{}" }, { sets: "null" }, { sets: sets(101) }, { sets: JSON.stringify([{ exercise: "x".repeat(20001) }]) },
    ]) await expect(add(change), JSON.stringify(change).slice(0, 60)).rejects.toThrow();
  });
});

describe("Tagesprotokoll und Ziele", () => {
  const NEW_ID = "00000000-0000-4000-8000-0000000000fd";
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);
  const wrong = (change: Row) => db.query(...insertSql("food_log", { ...TABLES.food_log!.row(PERSON_A), id: NEW_ID, ...change }));

  test("eintragen, ändern und löschen geht nur bei eigenen Zeilen", async () => {
    await as(PERSON_A, "insert into public.food_log (id, occurred_at, time_zone, name, amount) values ($1, now(), 'Europe/Berlin', 'Apfel', 150)", [NEW_ID]);
    expect((await db.query("select person_id, unit, water, kcal from public.food_log where id = $1", [NEW_ID])).rows).toEqual([{ person_id: PERSON_A, unit: "g", water: false, kcal: null }]);
    await as(PERSON_A, "update public.food_log set amount = 75.5");
    await as(PERSON_A, "update public.nutrition_goals set kcal = null, protein = 90");
    expect((await db.query("select amount::float from public.food_log where person_id = $1", [PERSON_B])).rows).toEqual([{ amount: 60 }]);
    expect((await db.query("select * from public.nutrition_goals where person_id = $1", [PERSON_B])).rows).toMatchObject([{ kcal: 2100, protein: null }]);
    await as(PERSON_A, "delete from public.food_log");
    await as(PERSON_A, "delete from public.nutrition_goals");
    expect((await db.query("select person_id from public.food_log")).rows).toEqual([{ person_id: PERSON_B }]);
    expect((await db.query("select person_id from public.nutrition_goals")).rows).toEqual([{ person_id: PERSON_B }]);
  });

  test("die Person lässt sich nicht mitschicken, eine fremde Kennung überschreibt nichts", async () => {
    const before = await everything("food_log");
    await expect(as(PERSON_A, "insert into public.food_log (id, person_id, occurred_at, time_zone, name, amount) values ($1, $2, now(), 'Europe/Berlin', 'x', 1)", [NEW_ID, PERSON_B])).rejects.toThrow("permission denied");
    await expect(as(PERSON_A, "insert into public.nutrition_goals (person_id, kcal) values ($1, 1)", [PERSON_B])).rejects.toThrow("permission denied");
    await expect(as(PERSON_A, "insert into public.food_log (id, occurred_at, time_zone, name, amount) values ($1, now(), 'Europe/Berlin', 'x', 1)", [PERSON_B])).rejects.toThrow("duplicate key");
    expect(await everything("food_log")).toEqual(before);
  });

  test.each([
    ["Menge 0", { amount: 0 }], ["Menge über 5000", { amount: 5000.1 }], ["Zeitzone unbekannt", { time_zone: "Mars/Olympus" }],
    ["Wasser mit kcal", { water: true, unit: "ml" }], ["Wasser in g", { water: true, kcal: null }], ["Zucker über Kohlenhydraten", { carbohydrates: 1, sugars: 2 }],
  ])("unmöglich: %s", async (_name, change) => {
    await expect(wrong(change)).rejects.toThrow();
  });

  test("Wasser ohne Nährwerte ist erlaubt", async () => {
    await wrong({ water: true, unit: "ml", kcal: null, name: "Wasser", amount: 250 });
  });
});

describe("Rezepte und Einkaufsliste", () => {
  const RECIPE = "00000000-0000-4000-8000-0000000000dd";
  const FOOD = "00000000-0000-4000-8000-0000000000de";
  const [ONE, TWO, THREE] = ["00000000-0000-4000-8000-0000000000c1", "00000000-0000-4000-8000-0000000000c2", "00000000-0000-4000-8000-0000000000c3"];
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);
  const save = (person: string, id: string, items: unknown, name = "Porridge", portions = 2) =>
    as(person, "select public.save_recipe($1, $2, $3, $4)", [id, name, portions, items]);
  const items = async (id: string) => (await db.query("select position, name, amount::float, unit, kcal::float, person_id from public.recipe_items where recipe_id = $1 order by position", [id])).rows;
  const wrong = (table: string, change: Row) => db.query(...insertSql(table, { ...TABLES[table]!.row(PERSON_A), ...(table === "recipe_items" ? {} : { id: RECIPE }), ...change }));

  beforeEach(async () => {
    await db.query("insert into public.foods (id, person_id, name, unit, kcal) values ($1, $2, 'Hafermilch', 'ml', 46.5)", [FOOD, PERSON_A]);
  });

  test("speichern: Name, Einheit und Nährwerte kommen aus dem eigenen Produkt, die Person aus der Anmeldung", async () => {
    expect((await save(PERSON_A, RECIPE, [{ id: ONE, food: FOOD, amount: 250 }, { id: TWO, food: PERSON_A, amount: 80.5 }])).rows).toEqual([{ save_recipe: "ok" }]);
    expect(await items(RECIPE)).toEqual([
      { position: 0, name: "Hafermilch", amount: 250, unit: "ml", kcal: 46.5, person_id: PERSON_A },
      { position: 1, name: "Hafermüsli", amount: 80.5, unit: "g", kcal: 372.5, person_id: PERSON_A },
    ]);
    expect((await db.query("select name, portions, person_id from public.recipes where id = $1", [RECIPE])).rows).toEqual([{ name: "Porridge", portions: 2, person_id: PERSON_A }]);
  });

  test("ändern: behaltene Zutaten bleiben Kopien, auch wenn sich das Produkt ändert oder fehlt", async () => {
    await save(PERSON_A, RECIPE, [{ id: ONE, food: FOOD, amount: 250 }, { id: TWO, food: PERSON_A, amount: 80 }]);
    await db.query("update public.foods set name = 'Sojamilch', kcal = 33 where id = $1", [FOOD]);
    await db.query("delete from public.foods where id = $1", [PERSON_A]);
    await save(PERSON_A, RECIPE, [{ id: TWO, amount: 60 }, { id: ONE, amount: 300 }, { id: THREE, food: FOOD, amount: 100 }], "Porridge mit Milch", 3);
    expect(await items(RECIPE)).toEqual([
      { position: 0, name: "Hafermüsli", amount: 60, unit: "g", kcal: 372.5, person_id: PERSON_A },
      { position: 1, name: "Hafermilch", amount: 300, unit: "ml", kcal: 46.5, person_id: PERSON_A },
      { position: 2, name: "Sojamilch", amount: 100, unit: "ml", kcal: 33, person_id: PERSON_A },
    ]);
    expect((await db.query("select name, portions from public.recipes where id = $1", [RECIPE])).rows).toEqual([{ name: "Porridge mit Milch", portions: 3 }]);
  });

  test("fehlt ein Produkt oder eine Zutat, ändert sich nichts", async () => {
    await save(PERSON_A, RECIPE, [{ id: ONE, food: FOOD, amount: 250 }]);
    const before = [await everything("recipes"), await everything("recipe_items")];
    for (const missing of [{ id: TWO, amount: 1 }, { id: PERSON_B, amount: 1 }, { id: TWO, food: PERSON_B, amount: 1 }, { id: TWO, food: "00000000-0000-4000-8000-000000000000", amount: 1 }, { amount: 1 }]) {
      await expect(save(PERSON_A, RECIPE, [{ id: ONE, amount: 100 }, missing], "Anders", 4)).rejects.toMatchObject({ code: "P0002" });
    }
    expect([await everything("recipes"), await everything("recipe_items")]).toEqual(before);
  });

  test("dieselbe Änderung ein zweites Mal ergibt dasselbe Rezept, eine veraltete Fassung geht nicht", async () => {
    await save(PERSON_A, RECIPE, [{ id: ONE, food: PERSON_A, amount: 80 }, { id: TWO, food: FOOD, amount: 300 }]);
    // Die erste Zutat fällt weg, dahinter kommt eine neue. Danach steht an jeder Stelle etwas anderes.
    const change = [{ id: TWO, amount: 300 }, { id: THREE, food: PERSON_A, amount: 2 }];
    await save(PERSON_A, RECIPE, change);
    const once = await items(RECIPE);
    expect(once).toMatchObject([{ position: 0, name: "Hafermilch", amount: 300 }, { position: 1, name: "Hafermüsli", amount: 2 }]);
    await save(PERSON_A, RECIPE, change);
    expect(await items(RECIPE)).toEqual(once);
    // Ein zweites Gerät hat noch die alte Fassung offen.
    await expect(save(PERSON_A, RECIPE, [{ id: ONE, amount: 90 }, { id: TWO, amount: 200 }])).rejects.toMatchObject({ code: "P0002" });
    expect(await items(RECIPE)).toEqual(once);
  });

  test("0 und 41 Zutaten gehen nicht, 40 schon", async () => {
    const many = (count: number) => Array.from({ length: count }, () => ({ id: crypto.randomUUID(), food: FOOD, amount: 1 }));
    for (const list of [[], many(41), {}]) await expect(save(PERSON_A, RECIPE, list)).rejects.toMatchObject({ code: "22023" });
    expect((await db.query("select 1 from public.recipes where id = $1", [RECIPE])).rows).toEqual([]);
    await save(PERSON_A, RECIPE, many(40));
    expect(await items(RECIPE)).toHaveLength(40);
  });

  test("die Kennung eines fremden Rezepts ändert nichts, auch nicht mit behaltenen Zutaten", async () => {
    const before = [await everything("recipes"), await everything("recipe_items")];
    await expect(save(PERSON_B, PERSON_A, [{ id: ONE, food: PERSON_B, amount: 1 }], "Fremd")).rejects.toThrow("row-level security");
    await expect(save(PERSON_B, PERSON_A, [{ id: PERSON_A, amount: 1 }], "Fremd")).rejects.toThrow("row-level security");
    expect([await everything("recipes"), await everything("recipe_items")]).toEqual(before);
  });

  test("ohne Anmeldung lässt sich nichts speichern", async () => {
    await expect(queryAs(db, "anon", null, "select public.save_recipe($1, 'x', 1, $2)", [RECIPE, [{ id: ONE, food: FOOD, amount: 1 }]])).rejects.toThrow("permission denied");
    await expect(queryAs(db, "authenticated", { role: "authenticated" }, "select public.save_recipe($1, 'x', 1, $2)", [RECIPE, [{ id: ONE, food: FOOD, amount: 1 }]])).rejects.toThrow("row-level security");
  });

  test("eine Zutat gehört immer zur Person ihres Rezepts", async () => {
    await expect(db.query("insert into public.recipe_items (recipe_id, id, person_id, position, name, amount) values ($1, $2, $2, 1, 'x', 1)", [PERSON_A, PERSON_B])).rejects.toThrow("foreign key");
    await expect(as(PERSON_B, "insert into public.recipe_items (recipe_id, id, position, name, amount) values ($1, gen_random_uuid(), 1, 'x', 1)", [PERSON_A])).rejects.toThrow("foreign key");
    await as(PERSON_A, "delete from public.recipes");
    expect((await db.query("select person_id from public.recipe_items")).rows).toEqual([{ person_id: PERSON_B }]);
  });

  test("abhaken, umbenennen und löschen geht nur bei eigenen Einträgen", async () => {
    await as(PERSON_A, "update public.shopping_items set done = true");
    await expect(as(PERSON_A, "update public.shopping_items set name = 'x'")).rejects.toThrow("permission denied");
    await as(PERSON_A, "update public.recipes set name = 'Müsli', portions = 1");
    expect((await db.query("select person_id, done from public.shopping_items order by person_id")).rows).toEqual([{ person_id: PERSON_A, done: true }, { person_id: PERSON_B, done: false }]);
    expect((await db.query("select person_id, name from public.recipes order by person_id")).rows).toEqual([{ person_id: PERSON_A, name: "Müsli" }, { person_id: PERSON_B, name: "Porridge" }]);
    await expect(as(PERSON_A, "insert into public.shopping_items (id, name) values ($1, 'x')", [PERSON_B])).rejects.toThrow("duplicate key");
  });

  test("ein eingetragenes Rezept hat Name und Kennung oder keins von beidem", async () => {
    const log = (change: Row) => db.query(...insertSql("food_log", { ...TABLES.food_log!.row(PERSON_A), id: RECIPE, ...change }));
    await expect(log({ recipe: "Porridge" })).rejects.toThrow("violates check constraint");
    await expect(log({ recipe_log: RECIPE })).rejects.toThrow("violates check constraint");
    await expect(log({ water: true, unit: "ml", kcal: null, recipe: "Porridge", recipe_log: RECIPE })).rejects.toThrow("violates check constraint");
    await expect(log({ recipe: "", recipe_log: RECIPE })).rejects.toThrow("violates check constraint");
    await log({ recipe: "Porridge", recipe_log: RECIPE });
  });

  test.each([
    ["recipes", "keine Portion", { portions: 0 }], ["recipes", "51 Portionen", { portions: 51 }], ["recipes", "leerer Name", { name: "" }], ["recipes", "zu langer Name", { name: "x".repeat(101) }],
    ["recipe_items", "Menge 0", { amount: 0 }], ["recipe_items", "Menge über 5000", { amount: 5000.1 }], ["recipe_items", "Stelle 40", { position: 40 }],
    ["recipe_items", "Einheit kg", { unit: "kg" }], ["recipe_items", "zu viele kcal", { kcal: 900.1 }], ["recipe_items", "Zucker über Kohlenhydraten", { carbohydrates: 1, sugars: 2 }],
    ["shopping_items", "Menge ohne Einheit", { amount: 100 }], ["shopping_items", "Einheit ohne Menge", { unit: "g" }], ["shopping_items", "Menge 0", { amount: 0, unit: "g" }],
    ["shopping_items", "Einheit Stück", { amount: 2, unit: "Stück" }], ["shopping_items", "leerer Name", { name: "" }],
  ])("%s lehnt ab: %s", async (table, _name, change) => {
    await db.exec(`truncate public.${table} cascade`);
    await expect(wrong(table, change)).rejects.toThrow("violates check constraint");
  });

  test("Grenzwerte sind erlaubt", async () => {
    await db.exec("truncate public.recipes, public.recipe_items, public.shopping_items");
    await wrong("recipes", { portions: 50, name: "ü".repeat(100) });
    await db.query(...insertSql("recipe_items", { ...TABLES.recipe_items!.row(PERSON_A), recipe_id: RECIPE, position: 39, amount: 5000, unit: "ml", kcal: 900 }));
    await wrong("shopping_items", { amount: 99999.9, unit: "ml" });
  });
});

describe("eigene Lebensmittel", () => {
  const NEW_ID = "00000000-0000-4000-8000-0000000000ff";
  const CODE = "2001234567893";
  const insert = "insert into public.foods (id, name) values ($1, 'Apfel')";
  const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", signedIn(person), sql, params);
  const wrong = (change: Row) => db.query(...insertSql("foods", { ...TABLES.foods!.row(PERSON_A), id: NEW_ID, code: null, ...change }));

  test("anlegen: die Person kommt aus der Anmeldung, Einheit g und unbekannte Werte bleiben leer", async () => {
    await as(PERSON_A, insert, [NEW_ID]);
    expect((await db.query("select person_id, code, unit, kcal, fat, salt from public.foods where id = $1", [NEW_ID])).rows).toEqual([
      { person_id: PERSON_A, code: null, unit: "g", kcal: null, fat: null, salt: null },
    ]);
  });

  test("anlegen geht nicht ohne Person und nicht ohne Anmeldung", async () => {
    await expect(queryAs(db, "authenticated", { role: "authenticated" }, insert, [NEW_ID])).rejects.toThrow(/row-level security|null value/);
    await expect(queryAs(db, "anon", null, insert, [NEW_ID])).rejects.toThrow("permission denied");
  });

  test("die Person lässt sich weder mitschicken noch ändern", async () => {
    const before = await everything("foods");
    await expect(as(PERSON_A, "insert into public.foods (id, person_id, name) values ($1, $2, 'Apfel')", [NEW_ID, PERSON_A])).rejects.toThrow("permission denied");
    await expect(as(PERSON_A, "update public.foods set person_id = $1", [PERSON_B])).rejects.toThrow("permission denied");
    expect(await everything("foods")).toEqual(before);
  });

  test("ändern und löschen trifft nur eigene Zeilen, auch ohne Einschränkung im Befehl", async () => {
    await as(PERSON_A, "update public.foods set name = 'Dinkelmüsli', kcal = 360");
    expect((await db.query("select person_id, name, kcal from public.foods order by person_id")).rows).toEqual([
      { person_id: PERSON_A, name: "Dinkelmüsli", kcal: 360 },
      { person_id: PERSON_B, name: "Hafermüsli", kcal: 372.5 },
    ]);
    await as(PERSON_A, "delete from public.foods");
    expect((await db.query("select person_id from public.foods")).rows).toEqual([{ person_id: PERSON_B }]);
  });

  test("die Kennung eines fremden Produkts überschreibt es nicht", async () => {
    const before = await everything("foods");
    await expect(as(PERSON_A, insert, [PERSON_B])).rejects.toThrow("duplicate key");
    expect((await as(PERSON_A, "update public.foods set name = 'x' where id = $1 returning id", [PERSON_B])).rows).toEqual([]);
    expect(await everything("foods")).toEqual(before);
  });

  test("zwei Personen dürfen dieselbe Nummer haben, eine Person nur einmal, ohne Nummer beliebig oft", async () => {
    expect((await db.query("select count(*)::int as n from public.foods where code = $1", [CODE])).rows).toEqual([{ n: 2 }]);
    await expect(as(PERSON_A, "insert into public.foods (id, code, name) values ($1, $2, 'Apfel')", [NEW_ID, CODE])).rejects.toThrow("duplicate key");
    await as(PERSON_A, insert, [NEW_ID]);
    await as(PERSON_A, insert, ["00000000-0000-4000-8000-0000000000fe"]);
    expect((await as(PERSON_A, "select code from public.foods order by code")).rows).toEqual([{ code: CODE }, { code: null }, { code: null }]);
  });

  test.each([
    ["kcal unter 0", { kcal: -0.1 }], ["zu viele kcal", { kcal: 900.1 }], ["kcal NaN", { kcal: "NaN" }],
    ["Fett unter 0", { fat: -0.01 }], ["mehr als 100 g Fett", { fat: 100.01 }], ["Fett NaN", { fat: "NaN" }],
    ["mehr als 100 g Salz", { salt: 100.01 }], ["Eiweiß NaN", { protein: "NaN" }], ["Ballaststoffe unter 0", { fiber: -1 }],
    ["gesättigte Fette über dem Fett", { fat: 2, saturated_fat: 2.01 }], ["Zucker über den Kohlenhydraten", { carbohydrates: 10, sugars: 10.01 }],
    ["leerer Name", { name: "" }], ["zu langer Name", { name: "ü".repeat(101) }], ["leere Marke", { brand: "" }], ["zu lange Marke", { brand: "x".repeat(101) }],
    ["Nummer mit 7 Ziffern", { code: "1234567" }], ["Nummer mit 12 Ziffern", { code: "036000291452" }], ["Nummer mit Buchstaben", { code: "200123456789x" }],
    ["Nummer mit Leerzeichen", { code: " 2001234567893" }], ["Einheit kg", { unit: "kg" }],
  ])("Produkt wird abgelehnt: %s", async (_, change) => {
    await expect(wrong(change)).rejects.toThrow("violates check constraint");
  });

  test("Grenzwerte sind erlaubt, ein Teil darf so groß sein wie das Ganze", async () => {
    await wrong({ code: "20012348", name: "ü".repeat(100), brand: "x", unit: "ml", kcal: 900, fat: 100, saturated_fat: 100, carbohydrates: 0, sugars: 0, fiber: 0, protein: 100, salt: 0 });
    await db.query(...insertSql("foods", { person_id: PERSON_A, id: "00000000-0000-4000-8000-0000000000fe", code: "12345678901231", name: "x" }));
    expect((await db.query("select kcal, fat, saturated_fat, sugars from public.foods where id = $1", [NEW_ID])).rows).toEqual([{ kcal: 900, fat: 100, saturated_fat: 100, sugars: 0 }]);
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
