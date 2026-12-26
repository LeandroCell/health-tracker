import type { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createFood } from "../../ernaehrung/aktionen";
import { emptyDraft } from "../../ernaehrung/eigene";
import { changeAmount, deleteLog, logFood, logFound, logWater, saveGoals } from "../../ernaehrung/protokoll-aktionen";
import { createDatabase, restAs } from "../support/supabase";

// Erfundene Personen, Produkte und Mengen. Die Datenbank ist echtes Postgres mit den Zugriffsregeln aus den Migrationen.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const FOOD = "00000000-0000-4000-8000-0000000000f0";
const ENTRY = "00000000-0000-4000-8000-0000000000e0";
const OTHER = "00000000-0000-4000-8000-0000000000e1";
const BERLIN = "Europe/Berlin";
const NOW = new Date("2026-01-15T09:30:00Z");
const FAILED = { error: "Das hat nicht geklappt. Versuch es später noch einmal." };
const RELOAD = { error: "Lade die Seite neu und versuch es noch einmal." };

const state = vi.hoisted(() => ({ person: "", db: undefined as unknown as PGlite, broken: false }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (path: string) => {
    throw new Error(`weiter zu ${path}`);
  },
}));
vi.mock("../../konto/sitzung", () => ({
  requirePerson: async () => {
    if (!state.person) throw Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/anmelden;307;" });
    return { id: state.person, email: "a@example.test" };
  },
  getAuthClient: async () => createClient("http://localhost:1", "sb_publishable_test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        if (state.broken) return Response.json({ code: "PGRST000", message: "nicht erreichbar" }, { status: 503 });
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const { status, data } = await restAs(state.db, { sub: state.person, role: "authenticated", aal: "aal1" }, init?.method ?? "GET", new URL(String(input)), body);
        return Response.json(data, { status });
      },
    },
  }),
}));

const log = async () => (await state.db.query<Record<string, unknown>>(
  "select id, person_id, occurred_at, time_zone, name, amount, unit, water, kcal, fat, sugars, carbohydrates from public.food_log order by person_id, occurred_at, id",
)).rows;
const goals = async () => (await state.db.query<Record<string, unknown>>("select * from public.nutrition_goals order by person_id")).rows;

/** Legt das Produkt der Person an, wie es die Seite „Produkt anlegen“ tut. */
async function addFood() {
  await expect(createFood({ ...emptyDraft(FOOD), name: "Hafermüsli", kcal: "372,5", carbohydrates: "58", sugars: "12" })).rejects.toThrow("weiter zu");
}

beforeAll(async () => {
  state.db = await createDatabase();
});
afterAll(() => state.db.close());
beforeEach(async () => {
  await state.db.exec("truncate public.foods, public.food_log, public.nutrition_goals");
  state.person = PERSON_A;
  state.broken = false;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("Wasser für heute gilt jetzt, mit der Zeitzone des Geräts", async () => {
  expect(await logWater(ENTRY, "250", BERLIN, "2026-01-15")).toEqual({ done: true });
  expect(await log()).toEqual([{
    id: ENTRY, person_id: PERSON_A, occurred_at: NOW, time_zone: BERLIN, name: "Wasser", amount: 250, unit: "ml", water: true, kcal: null, fat: null, sugars: null, carbohydrates: null,
  }]);
});

test("Essen: Name, Einheit und Nährwerte kommen aus dem eigenen Produkt, Werte aus dem Browser zählen nicht", async () => {
  await addFood();
  // Wer die Aktion von Hand aufruft, kann mehr mitschicken. Es wird nicht gelesen.
  const call = logFood as (...args: unknown[]) => ReturnType<typeof logFood>;
  expect(await call(ENTRY, FOOD, "45,25", BERLIN, undefined, { name: "Anders", kcal: 1, person_id: PERSON_B })).toEqual({ done: true });
  expect(await log()).toEqual([{
    id: ENTRY, person_id: PERSON_A, occurred_at: NOW, time_zone: BERLIN, name: "Hafermüsli", amount: 45.3, unit: "g", water: false, kcal: 372.5, fat: null, sugars: 12, carbohydrates: 58,
  }]);
});

test("Treffer aus der Suche: Grundlebensmittel, Marke und früherer Eintrag", async () => {
  expect(await logFound(ENTRY, "base", "C133000", "80", BERLIN, "2026-01-15", "morning")).toEqual({ done: true });
  expect(await log()).toEqual([expect.objectContaining({ person_id: PERSON_A, name: "Hafer Flocken", unit: "g", kcal: 348, fat: 6.65, water: false, occurred_at: NOW })]);

  vi.stubGlobal("fetch", async (url: string) => {
    expect(String(url)).toContain("/product/2001234567893?");
    return Response.json({ product: { product_name: "Limonade", nutrition: { aggregated_set: { per: "100ml", nutrients: { "energy-kcal": { value: 42, unit: "kcal" } } } } } });
  });
  expect(await logFound(OTHER, "brand", "2001234567893", "330", BERLIN, "2026-01-15", "evening")).toEqual({ done: true });
  vi.unstubAllGlobals();
  // Abend liegt noch vor uns, also gilt die feste Uhrzeit.
  expect((await log())[1]).toMatchObject({ name: "Limonade", unit: "ml", amount: 330, kcal: 42, fat: null, occurred_at: new Date("2026-01-15T18:30:00Z") });

  const again = "00000000-0000-4000-8000-0000000000e2";
  expect(await logFound(again, "log", ENTRY, "50", BERLIN, "2026-01-14", "noon")).toEqual({ done: true });
  expect((await log())[0]).toMatchObject({ id: again, name: "Hafer Flocken", amount: 50, kcal: 348, occurred_at: new Date("2026-01-14T11:30:00Z") });
});

test("Treffer aus der Suche: fremde Einträge, Unbekanntes und Störungen legen nichts an", async () => {
  await logFound(ENTRY, "base", "C133000", "80", BERLIN, "2026-01-15", "morning");
  state.person = PERSON_B;
  expect(await logFound(OTHER, "log", ENTRY, "50", BERLIN, "2026-01-15", "noon")).toEqual({ error: "Den Eintrag gibt es nicht mehr." });
  for (const [source, key, day, part] of [["base", "X", "2026-01-15", "noon"], ["fremd", "C133000", "2026-01-15", "noon"], ["brand", "123", "2026-01-15", "noon"], ["base", 5, "2026-01-15", "noon"], ["base", "C133000", "2026-01-15", "toString"], ["base", "C133000", "2026-01-15", undefined]] as const)
    expect(await logFound(OTHER, source, key, "50", BERLIN, day, part)).toEqual(RELOAD);
  expect(await logFound(OTHER, "base", "C133000", "0", BERLIN, "2026-01-15", "noon")).toEqual({ error: "Gib eine Menge von 0,1 bis 5000 ein." });
  vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
  expect(await logFound(OTHER, "brand", "2001234567893", "50", BERLIN, "2026-01-15", "noon")).toEqual({ error: "Open Food Facts antwortet gerade nicht. Versuch es später noch einmal." });
  vi.unstubAllGlobals();
  expect(await log()).toHaveLength(1);
});

test("ein früherer Tag gilt um 12 Uhr am Ort der Person, auch am Tag der Zeitumstellung", async () => {
  vi.setSystemTime(new Date("2026-04-02T08:00:00Z"));
  expect(await logWater(ENTRY, "500", BERLIN, "2026-03-29")).toEqual({ done: true });
  expect(await logWater(OTHER, "500", "Asia/Tokyo", "2026-04-01")).toEqual({ done: true });
  expect((await log()).map(({ occurred_at, time_zone }) => [occurred_at, time_zone])).toEqual([
    [new Date("2026-03-29T10:00:00Z"), BERLIN],
    [new Date("2026-04-01T03:00:00Z"), "Asia/Tokyo"],
  ]);
});

test("welcher Tag heute ist, sagt die Zeitzone des Geräts, und künftige Tage gehen nicht", async () => {
  // 9:30 Uhr in UTC ist in Honolulu noch der Vortag.
  expect(await logWater(ENTRY, "250", "Pacific/Honolulu", "2026-01-15")).toEqual({ error: "Dieser Tag hat noch nicht begonnen." });
  expect(await logWater(ENTRY, "250", "Pacific/Honolulu", "2026-01-14")).toEqual({ done: true });
  expect(await log()).toMatchObject([{ occurred_at: NOW }]);
  expect(await logWater(OTHER, "250", BERLIN, "2026-01-16")).toEqual({ error: "Dieser Tag hat noch nicht begonnen." });
});

test("doppeltes Senden legt nichts doppelt an", async () => {
  await addFood();
  expect(await logFood(ENTRY, FOOD, "50", BERLIN)).toEqual({ done: true });
  expect(await logFood(ENTRY, FOOD, "50", BERLIN)).toEqual({ done: true });
  expect(await logWater(OTHER, "250", BERLIN)).toEqual({ done: true });
  expect(await logWater(OTHER, "250", BERLIN)).toEqual({ done: true });
  expect((await log()).map(({ id }) => id)).toEqual([ENTRY, OTHER]);
});

test("ein fremdes Produkt lässt sich nicht eintragen", async () => {
  await addFood();
  state.person = PERSON_B;
  expect(await logFood(ENTRY, FOOD, "50", BERLIN)).toEqual({ error: "Das Produkt gibt es nicht mehr." });
  expect(await logFood(ENTRY, "kein-produkt", "50", BERLIN)).toEqual({ error: "Das Produkt gibt es nicht mehr." });
  expect(await log()).toEqual([]);
});

test("einen fremden Eintrag sieht, ändert und löscht niemand, auch nicht mit seiner Kennung", async () => {
  expect(await logWater(ENTRY, "250", BERLIN)).toEqual({ done: true });
  const before = await log();
  state.person = PERSON_B;
  expect(await logWater(ENTRY, "500", BERLIN)).toEqual(RELOAD);
  expect(await changeAmount(ENTRY, "500")).toEqual({ error: "Den Eintrag gibt es nicht mehr." });
  expect(await deleteLog(ENTRY)).toEqual({ done: true });
  expect(await log()).toEqual(before);
});

test("Menge ändern und löschen, auch ein zweites Mal", async () => {
  expect(await logWater(ENTRY, "250", BERLIN)).toEqual({ done: true });
  expect(await changeAmount(ENTRY, "330,0")).toEqual({ done: true });
  expect(await log()).toMatchObject([{ amount: 330, occurred_at: NOW }]);
  expect(await changeAmount(ENTRY, "0")).toEqual({ error: "Gib eine Menge von 0,1 bis 5000 ein." });
  expect(await deleteLog(ENTRY)).toEqual({ done: true });
  expect(await deleteLog(ENTRY)).toEqual({ done: true });
  expect(await log()).toEqual([]);
  expect(await changeAmount(ENTRY, "100")).toEqual({ error: "Den Eintrag gibt es nicht mehr." });
  expect(await deleteLog("1; drop table food_log")).toEqual({ error: "Den Eintrag gibt es nicht mehr." });
});

test("jede Aktion prüft die Werte selbst noch einmal", async () => {
  await addFood();
  expect(await logWater("1", "250", BERLIN)).toEqual(RELOAD);
  expect(await logWater(ENTRY, "250", "Mond/Krater")).toEqual(RELOAD);
  expect(await logWater(ENTRY, 250, BERLIN)).toEqual({ error: "Gib eine Menge von 0,1 bis 5000 ein." });
  expect(await logWater(ENTRY, "5000,1", BERLIN)).toEqual({ error: "Gib eine Menge von 0,1 bis 5000 ein." });
  expect(await logFood(ENTRY, FOOD, "50", BERLIN, "2026-02-30")).toEqual(RELOAD);
  expect(await logFood(ENTRY, FOOD, "50", BERLIN, "15.01.2026")).toEqual(RELOAD);
  expect(await logFood(ENTRY, FOOD, "50", BERLIN, "1999-12-31")).toEqual(RELOAD);
  expect(await log()).toEqual([]);
});

test("Ziele: anlegen, ändern, leer heißt kein Ziel, eine Zeile je Person", async () => {
  await expect(saveGoals({ kcal: "2100", protein: "", fat: " ", carbohydrates: "250", water: "2000" })).rejects.toThrow("weiter zu /eintragen/ernaehrung");
  await expect(saveGoals({ kcal: "", protein: "120", water: "2000" })).rejects.toThrow("weiter zu");
  state.person = PERSON_B;
  await expect(saveGoals({ kcal: "1800", person_id: PERSON_A })).rejects.toThrow("weiter zu");
  expect(await goals()).toEqual([
    { person_id: PERSON_A, kcal: null, protein: 120, fat: null, carbohydrates: null, water: 2000 },
    { person_id: PERSON_B, kcal: 1800, protein: null, fat: null, carbohydrates: null, water: null },
  ]);
});

test("Ziele: falsche Eingaben werden je Feld gemeldet, nichts wird gespeichert", async () => {
  expect(await saveGoals({ kcal: "2.100", water: "0", protein: 5 })).toEqual({
    errors: { kcal: "Gib eine ganze Zahl von 1 bis 20000 ein.", protein: "Gib eine ganze Zahl von 1 bis 2000 ein.", water: "Gib eine ganze Zahl von 1 bis 20000 ein." },
  });
  expect(await goals()).toEqual([]);
});

test("jede Aktion braucht eine Anmeldung", async () => {
  state.person = "";
  for (const attempt of [() => logFood(ENTRY, FOOD, "50", BERLIN), () => logWater(ENTRY, "250", BERLIN), () => changeAmount(ENTRY, "1"), () => deleteLog(ENTRY), () => saveGoals({})]) {
    await expect(attempt()).rejects.toThrow("NEXT_REDIRECT");
  }
});

test("bei einer Störung eine verständliche Meldung", async () => {
  state.broken = true;
  for (const attempt of [() => logFood(ENTRY, FOOD, "50", BERLIN), () => logWater(ENTRY, "250", BERLIN), () => changeAmount(ENTRY, "1"), () => deleteLog(ENTRY), () => saveGoals({ kcal: "1" })]) {
    expect(await attempt()).toEqual(FAILED);
  }
});
