import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createDatabase, queryAs } from "../tests/support/supabase";

// Erfundene Personen und Werte, nur für diese Tests.
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const HABIT = "00000000-0000-4000-8000-000000000001";
const FOREIGN = "00000000-0000-4000-8000-000000000002";

let db: PGlite;
const as = (person: string, sql: string, params?: unknown[]) => queryAs(db, "authenticated", { sub: person, role: "authenticated" }, sql, params);
const check = (person: string, habit: string, day: string) => as(person, "insert into public.habit_checks (habit_id, day) values ($1, $2)", [habit, day]);
const habitsOf = async (person: string) => (await as(person, "select public.my_habits() as list")).rows[0] as { list: { id: string; days: string[] }[] };

beforeAll(async () => {
  db = await createDatabase();
});
afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("truncate public.habits, public.habit_checks");
  for (const [person, id] of [[A, HABIT], [B, FOREIGN]] as const) await as(person, "insert into public.habits (id, name, weekly_goal) values ($1, 'Dehnen', 3)", [id]);
  await check(A, HABIT, "2026-01-15");
});

test("jeder bekommt nur eigene Gewohnheiten, mit ihren Tagen in der richtigen Reihenfolge", async () => {
  await check(A, HABIT, "2026-01-12");
  expect((await habitsOf(A)).list).toMatchObject([{ id: HABIT, days: ["2026-01-12", "2026-01-15"] }]);
  expect((await habitsOf(B)).list).toMatchObject([{ id: FOREIGN, days: [] }]);
  await expect(queryAs(db, "anon", null, "select public.my_habits()")).rejects.toThrow(/permission denied/);
});

test("ein Tag lässt sich nur einmal abhaken", async () => {
  await expect(check(A, HABIT, "2026-01-15")).rejects.toMatchObject({ code: "23505" });
});

test("an eine fremde Gewohnheit lässt sich nichts hängen", async () => {
  await expect(check(A, FOREIGN, "2026-01-15")).rejects.toMatchObject({ code: "23503" });
});

test("die Person lässt sich nicht mitschicken", async () => {
  await expect(as(A, "insert into public.habits (id, person_id, name, weekly_goal) values (gen_random_uuid(), $1, 'x', 1)", [B])).rejects.toThrow(/permission denied/);
  await expect(as(A, "insert into public.habit_checks (person_id, habit_id, day) values ($1, $2, '2026-01-15')", [B, FOREIGN])).rejects.toThrow(/permission denied/);
});

test("ändern und löschen trifft nur eigene Zeilen, auch ohne Einschränkung im Befehl", async () => {
  await check(B, FOREIGN, "2026-01-15");
  await as(A, "update public.habits set name = 'Lesen', archived_at = now()");
  await as(A, "delete from public.habit_checks");
  await as(A, "delete from public.habits");
  expect((await habitsOf(A)).list).toEqual([]);
  expect((await habitsOf(B)).list).toMatchObject([{ name: "Dehnen", archived_at: null, days: ["2026-01-15"] }]);
});

test("bekommt eine Person eine neue Kennung, ziehen ihre Haken mit um", async () => {
  const C = "00000000-0000-4000-8000-00000000000c";
  await db.query("update public.habits set person_id = $1 where person_id = $2", [C, A]);
  expect((await habitsOf(C)).list).toMatchObject([{ id: HABIT, days: ["2026-01-15"] }]);
  expect((await habitsOf(A)).list).toEqual([]);
});

test("mit einer Gewohnheit verschwinden ihre Haken", async () => {
  await as(A, "delete from public.habits where id = $1", [HABIT]);
  expect((await db.query("select * from public.habit_checks")).rows).toEqual([]);
});

test.each([["name", "''"], ["name", "repeat('x', 41)"], ["symbol", "'<b>'"], ["weekly_goal", "0"], ["weekly_goal", "8"]])("unmögliche Angabe: %s = %s", async (column, value) => {
  await expect(as(A, `update public.habits set ${column} = ${value}`)).rejects.toMatchObject({ code: "23514" });
});

test("viele Jahre passen in eine Abfrage", async () => {
  await db.query("insert into public.habit_checks select $1, $2, day::date from generate_series('2020-01-01'::date, '2025-12-31', '1 day') day", [A, HABIT]);
  expect((await habitsOf(A)).list[0]!.days).toHaveLength(2193);
});

test("Herunterladen und Löschen erfassen beide Tabellen, nur für die eigene Person", async () => {
  await check(B, FOREIGN, "2026-01-15");
  const { rows } = await as(A, "select public.export_my_data() as data");
  expect((rows[0] as { data: object }).data).toMatchObject({ habits: [{ id: HABIT }], habit_checks: [{ habit_id: HABIT, day: "2026-01-15" }], weight_photos: [], ingest_keys: [] });
  await as(A, "select public.delete_my_data()");
  expect((await habitsOf(A)).list).toEqual([]);
  expect((await habitsOf(B)).list).toMatchObject([{ days: ["2026-01-15"] }]);
});

test("der Server darf für die Sicherung nur lesen und anlegen", async () => {
  await expect(queryAs(db, "service_role", null, "select * from public.habits")).resolves.toBeDefined();
  await expect(queryAs(db, "service_role", null, "delete from public.habits")).rejects.toThrow(/permission denied/);
});
