import type { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { changeFood, createFood, deleteFood, lookUp } from "../../ernaehrung/aktionen";
import { type FoodDraft, emptyDraft } from "../../ernaehrung/eigene";
import { createDatabase, restAs } from "../support/supabase";

// Erfundene Personen und Produkte. Die Datenbank ist echtes Postgres mit den Zugriffsregeln aus den Migrationen.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const ID = "00000000-0000-4000-8000-0000000000f0";
const OTHER_ID = "00000000-0000-4000-8000-0000000000f1";
const CODE = "2001234567893";
const UNKNOWN = "2005550001116";

const state = vi.hoisted(() => ({ person: "", db: undefined as unknown as PGlite, broken: false }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (path: string) => {
    throw new Error(`weiter zu ${path}`);
  },
}));
vi.mock("../../konto/sitzung", () => ({
  requirePerson: async () => {
    // So sieht eine Weiterleitung von Next.js aus. Die Aktionen dürfen sie nicht als Störung schlucken.
    if (!state.person) throw Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/anmelden;307;" });
    return { id: state.person, email: "a@example.test" };
  },
  // Die echte Bibliothek, aber jede Anfrage geht an die Datenbank im Arbeitsspeicher, mit der Anmeldung der Person.
  getAuthClient: async () => createClient("http://localhost:1", "sb_publishable_test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        addresses.push(String(input));
        if (state.broken) return Response.json({ code: "PGRST000", message: "nicht erreichbar" }, { status: 503 });
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const { status, data } = await restAs(state.db, { sub: state.person, role: "authenticated", aal: "aal1" }, init?.method ?? "GET", new URL(String(input)), body);
        return Response.json(data, { status });
      },
    },
  }),
}));

const draft = (change: Partial<FoodDraft> = {}): FoodDraft => ({ ...emptyDraft(ID), name: "Hafermüsli", code: CODE, kcal: "372,5", sugars: "12", carbohydrates: "58", ...change });
const rows = async () => (await state.db.query<Record<string, unknown>>("select id, person_id, code, name, kcal, sugars from public.foods order by person_id, name")).rows;
const logged: unknown[][] = [];
/** Adressen aller Abfragen an die Datenbank. Supabase führt sie in seinen Protokollen. */
const addresses: string[] = [];

beforeAll(async () => {
  state.db = await createDatabase();
});
afterAll(() => state.db.close());
beforeEach(async () => {
  await state.db.exec("truncate public.foods");
  state.person = PERSON_A;
  state.broken = false;
  logged.length = 0;
  addresses.length = 0;
  vi.spyOn(console, "error").mockImplementation((...args) => void logged.push(args));
  // Open Food Facts kennt in diesen Tests nichts. Echte Abfragen gibt es nie.
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 404 }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  // Die Nummer verrät, was jemand isst. Sie steht in keinem Protokoll.
  expect(JSON.stringify(logged)).not.toContain(CODE);
  expect(addresses.filter((address) => address.includes(CODE) || address.includes(UNKNOWN))).toEqual([]);
});

test("anlegen, danach findet der Scan das eigene Produkt", async () => {
  await expect(createFood(draft())).rejects.toThrow("weiter zu /eintragen/ernaehrung");
  expect(await rows()).toEqual([{ id: ID, person_id: PERSON_A, code: CODE, name: "Hafermüsli", kcal: 372.5, sugars: 12 }]);
  expect(await lookUp(CODE)).toEqual({
    kind: "found", source: "own", id: ID, unit: "g",
    food: { code: CODE, name: "Hafermüsli", brand: null, basis: "je 100 g", nutrients: { kcal: 372.5, fat: null, saturatedFat: null, carbohydrates: 58, sugars: 12, fiber: null, protein: null, salt: null } },
  });
});

test("ohne eigenes Produkt fragt der Scan bei Open Food Facts", async () => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    asked.push(String(input));
    return new Response("{}", { status: 404 });
  });
  expect(await lookUp(UNKNOWN)).toEqual({ kind: "unknown" });
  expect(asked).toEqual([expect.stringContaining(`/product/${UNKNOWN}?`)]);
});

test("ist der eigene Bestand nicht lesbar, ist das ein Fehler und keine Frage an Open Food Facts", async () => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    asked.push(String(input));
    return new Response("{}", { status: 404 });
  });
  state.broken = true;
  expect(await lookUp(CODE)).toEqual({ kind: "failed", error: "Das hat nicht geklappt. Versuch es später noch einmal." });
  expect(asked).toEqual([]);
});

test("doppeltes Senden legt nichts doppelt an, auch mit geänderten Werten", async () => {
  await expect(createFood(draft())).rejects.toThrow("weiter zu");
  await expect(createFood(draft({ kcal: "380" }))).rejects.toThrow("weiter zu");
  expect(await rows()).toMatchObject([{ id: ID, kcal: 380 }]);
});

test("dieselbe Nummer mit neuer Kennung: Meldung am Feld, nichts geändert", async () => {
  await expect(createFood(draft())).rejects.toThrow("weiter zu");
  const before = await rows();
  expect(await createFood(draft({ id: OTHER_ID, name: "Anderes Müsli" }))).toEqual({ errors: { code: "Zu dieser Nummer hast du schon ein eigenes Produkt." } });
  expect(await rows()).toEqual(before);
});

test("ohne Nummer gibt es beliebig viele, zwei Personen dürfen dieselbe Nummer haben", async () => {
  await expect(createFood(draft({ code: "" }))).rejects.toThrow("weiter zu");
  await expect(createFood(draft({ id: OTHER_ID, code: "" }))).rejects.toThrow("weiter zu");
  state.person = PERSON_B;
  await expect(createFood(draft({ id: "00000000-0000-4000-8000-0000000000f2" }))).rejects.toThrow("weiter zu");
  expect((await rows()).map(({ person_id, code }) => [person_id, code])).toEqual([[PERSON_A, null], [PERSON_A, null], [PERSON_B, CODE]]);
});

test("die Kennung eines fremden Produkts überschreibt es nicht", async () => {
  await expect(createFood(draft())).rejects.toThrow("weiter zu");
  state.person = PERSON_B;
  const before = await rows();
  expect(await createFood(draft({ code: "", name: "Fremd" }))).toEqual({ errors: { code: "Zu dieser Nummer hast du schon ein eigenes Produkt." } });
  expect(await changeFood(draft({ name: "Fremd" }))).toEqual({ error: "Das Produkt gibt es nicht mehr." });
  await expect(deleteFood(ID)).rejects.toThrow("weiter zu");
  expect(await rows()).toEqual(before);
  expect(await lookUp(CODE)).toEqual({ kind: "unknown" });
});

test("ändern: neue Werte, und eine schon vergebene Nummer wird gemeldet", async () => {
  await expect(createFood(draft())).rejects.toThrow("weiter zu");
  await expect(createFood(draft({ id: OTHER_ID, code: "", name: "Apfel" }))).rejects.toThrow("weiter zu");
  await expect(changeFood(draft({ name: "Hafermüsli fein", kcal: "", sugars: "" }))).rejects.toThrow("weiter zu");
  expect(await rows()).toMatchObject([{ name: "Apfel" }, { name: "Hafermüsli fein", kcal: null, sugars: null }]);
  expect(await changeFood(draft({ id: OTHER_ID, name: "Apfel" }))).toEqual({ errors: { code: "Zu dieser Nummer hast du schon ein eigenes Produkt." } });
});

test("löschen, auch ein zweites Mal", async () => {
  await expect(createFood(draft())).rejects.toThrow("weiter zu");
  await expect(deleteFood(ID)).rejects.toThrow("weiter zu");
  await expect(deleteFood(ID)).rejects.toThrow("weiter zu");
  expect(await rows()).toEqual([]);
  expect(await deleteFood("1; drop table foods")).toEqual({ error: "Das Produkt gibt es nicht mehr." });
});

test("jede Aktion prüft die Werte selbst noch einmal", async () => {
  expect(await createFood(draft({ kcal: "1e3", sugars: "60" }))).toEqual({ errors: { kcal: "Gib eine Zahl von 0 bis 900 ein.", sugars: "Kann nicht mehr sein als Kohlenhydrate." } });
  expect(await changeFood({ ...draft(), name: 5 })).toEqual({ errors: { name: "Gib einen Namen ein." } });
  expect(await rows()).toEqual([]);
  // Die Person lässt sich nicht mitschicken.
  await expect(createFood({ ...draft(), person_id: PERSON_B })).rejects.toThrow("weiter zu");
  expect(await rows()).toMatchObject([{ person_id: PERSON_A }]);
});

test("jede Aktion braucht eine Anmeldung", async () => {
  state.person = "";
  for (const attempt of [() => createFood(draft()), () => changeFood(draft()), () => deleteFood(ID), () => lookUp(CODE)]) await expect(attempt()).rejects.toThrow("NEXT_REDIRECT");
  expect(await rows()).toEqual([]);
});

test("bei einer Störung eine verständliche Meldung, ohne Nummer im Protokoll", async () => {
  state.broken = true;
  for (const attempt of [() => createFood(draft()), () => changeFood(draft()), () => deleteFood(ID)]) {
    expect(await attempt()).toEqual({ error: "Das hat nicht geklappt. Versuch es später noch einmal." });
  }
});
