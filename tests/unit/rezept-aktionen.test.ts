import type { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { getLog } from "../../ernaehrung/protokoll-daten";
import { getRecipes, getShopping } from "../../ernaehrung/rezept-daten";
import {
  addShopping, clearDone, deleteRecipe, deleteRecipeLog, logRecipe, saveRecipe, setShoppingDone, shopRecipe,
} from "../../ernaehrung/rezept-aktionen";
import { createDatabase, restAs } from "../support/supabase";

// Erfundene Personen, Produkte, Rezepte und Mengen. Die Datenbank ist echtes Postgres mit den Zugriffsregeln aus den Migrationen.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const OATS = "00000000-0000-4000-8000-0000000000f1";
const MILK = "00000000-0000-4000-8000-0000000000f2";
const OATS_B = "00000000-0000-4000-8000-0000000000f3";
const MILK_B = "00000000-0000-4000-8000-0000000000f4";
const RECIPE = "00000000-0000-4000-8000-0000000000d1";
const ATTEMPT = "00000000-0000-4000-8000-0000000000e1";
const OTHER = "00000000-0000-4000-8000-0000000000e2";
const ITEM_OATS = "00000000-0000-4000-8000-0000000000c1";
const ITEM_MILK = "00000000-0000-4000-8000-0000000000c2";
const ITEM_NEW = "00000000-0000-4000-8000-0000000000c3";
const BERLIN = "Europe/Berlin";
const NOW = new Date("2026-01-15T09:30:00Z");
const FAILED = { error: "Das hat nicht geklappt. Versuch es später noch einmal." };
const RELOAD = { error: "Lade die Seite neu und versuch es noch einmal." };
const SAVED = "weiter zu /eintragen/ernaehrung";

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
  "select id, person_id, occurred_at, time_zone, name, amount, unit, recipe, recipe_log, kcal, protein from public.food_log order by person_id, name",
)).rows;
const shopping = async () => (await state.db.query<Record<string, unknown>>("select id, person_id, name, amount, unit, done from public.shopping_items order by person_id, created_at, name")).rows;
const items = async (recipe = RECIPE) => (await state.db.query<Record<string, unknown>>("select position, name, amount, unit, kcal from public.recipe_items where recipe_id = $1 order by position", [recipe])).rows;

/** Zwei eigene Produkte der Person und ein Rezept daraus für zwei Portionen. */
async function addRecipe(person = PERSON_A, id = RECIPE) {
  const [oats, milk] = person === PERSON_A ? [OATS, MILK] : [OATS_B, MILK_B];
  await state.db.query("insert into public.foods (id, person_id, name, unit, kcal, protein) values ($1, $3, 'Haferflocken', 'g', 370, 13.5), ($2, $3, 'Hafermilch', 'ml', 46, null) on conflict do nothing", [oats, milk, person]);
  const before = state.person;
  state.person = person;
  await expect(saveRecipe({ id, name: "Porridge", portions: "2", items: [{ id: ITEM_OATS, food: oats, amount: "80" }, { id: ITEM_MILK, food: milk, amount: "300,5" }] })).rejects.toThrow(SAVED);
  state.person = before;
}

beforeAll(async () => {
  state.db = await createDatabase();
});
afterAll(() => state.db.close());
beforeEach(async () => {
  await state.db.exec("truncate public.foods, public.food_log, public.recipes, public.recipe_items, public.shopping_items");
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

describe("Rezept speichern", () => {
  test("anlegen: Name und Nährwerte kommen aus den eigenen Produkten, danach zurück zur Ernährung", async () => {
    await addRecipe();
    expect(await items()).toEqual([
      { position: 0, name: "Haferflocken", amount: 80, unit: "g", kcal: 370 },
      { position: 1, name: "Hafermilch", amount: 300.5, unit: "ml", kcal: 46 },
    ]);
    expect(await getRecipes()).toMatchObject([{ id: RECIPE, name: "Porridge", portions: 2, ingredients: [{ name: "Haferflocken", nutrients: { kcal: 370, protein: 13.5 } }, { name: "Hafermilch" }] }]);
  });

  test("ändern: behaltene Zutaten bleiben, wie sie gespeichert sind, auch ohne das Produkt", async () => {
    await addRecipe();
    await state.db.query("delete from public.foods where id = $1", [MILK]);
    await expect(saveRecipe({ id: RECIPE, name: "Porridge groß", portions: "4", items: [{ id: ITEM_MILK, amount: "600" }, { id: ITEM_NEW, food: OATS, amount: "160" }] })).rejects.toThrow(SAVED);
    expect(await items()).toEqual([
      { position: 0, name: "Hafermilch", amount: 600, unit: "ml", kcal: 46 },
      { position: 1, name: "Haferflocken", amount: 160, unit: "g", kcal: 370 },
    ]);
  });

  test("gibt es ein Produkt nicht mehr, wird nichts gespeichert und die Meldung sagt, was zu tun ist", async () => {
    await addRecipe();
    await state.db.query("delete from public.foods where id = $1", [OATS]);
    expect(await saveRecipe({ id: RECIPE, name: "Anders", portions: "1", items: [{ id: ITEM_OATS, amount: "50" }, { id: ITEM_NEW, food: OATS, amount: "50" }] })).toEqual({
      error: "Ein Produkt oder eine Zutat gibt es nicht mehr. Lade die Seite neu und versuch es noch einmal.",
    });
    expect((await getRecipes())[0]).toMatchObject({ name: "Porridge", portions: 2 });
    expect(await items()).toHaveLength(2);
  });

  test("ein fremdes Produkt geht nicht, ein fremdes Rezept bleibt unverändert", async () => {
    await addRecipe();
    state.person = PERSON_B;
    expect(await saveRecipe({ id: OTHER, name: "Fremd", portions: "1", items: [{ id: ITEM_NEW, food: OATS, amount: "50" }] })).toEqual({
      error: "Ein Produkt oder eine Zutat gibt es nicht mehr. Lade die Seite neu und versuch es noch einmal.",
    });
    expect(await saveRecipe({ id: RECIPE, name: "Fremd", portions: "1", items: [{ id: ITEM_OATS, amount: "50" }] })).toEqual(FAILED);
    expect(await getRecipes()).toEqual([]);
    state.person = PERSON_A;
    expect(await getRecipes()).toMatchObject([{ name: "Porridge", portions: 2 }]);
  });

  test("falsche Eingaben werden je Feld gemeldet, nichts wird gespeichert", async () => {
    expect(await saveRecipe({ id: RECIPE, name: "", portions: "0", items: [{ id: ITEM_NEW, food: "", amount: "abc" }] })).toEqual({
      errors: { name: "Gib einen Namen ein.", portions: "Gib eine ganze Zahl von 1 bis 50 ein.", food0: "Wähl ein Produkt.", amount0: "Gib eine Menge von 0,1 bis 5000 ein." },
    });
    expect(await getRecipes()).toEqual([]);
  });

  test("doppeltes Senden ergibt ein Rezept, löschen geht auch ein zweites Mal", async () => {
    await addRecipe();
    await addRecipe();
    expect(await getRecipes()).toHaveLength(1);
    await expect(deleteRecipe(RECIPE)).rejects.toThrow(SAVED);
    await expect(deleteRecipe(RECIPE)).rejects.toThrow(SAVED);
    expect(await getRecipes()).toEqual([]);
    expect(await items()).toEqual([]);
    expect(await deleteRecipe("1; drop table recipes")).toEqual({ error: "Das Rezept gibt es nicht mehr." });
  });
});

describe("Rezept eintragen", () => {
  test("je Zutat eine Zeile, auf die Portionen gerechnet, mit Name und Kennung des Rezepts", async () => {
    await addRecipe();
    expect(await logRecipe(ATTEMPT, RECIPE, "1,5", BERLIN, "2026-01-15")).toEqual({ done: true });
    const rows = await log();
    expect(rows).toEqual([
      { id: expect.any(String), person_id: PERSON_A, occurred_at: NOW, time_zone: BERLIN, name: "Haferflocken", amount: 60, unit: "g", recipe: "Porridge", recipe_log: ATTEMPT, kcal: 370, protein: 13.5 },
      { id: expect.any(String), person_id: PERSON_A, occurred_at: NOW, time_zone: BERLIN, name: "Hafermilch", amount: 225.4, unit: "ml", recipe: "Porridge", recipe_log: ATTEMPT, kcal: 46, protein: null },
    ]);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(2);
  });

  test("die Zutaten stehen im Tag in der Reihenfolge des Rezepts", async () => {
    await state.db.query("insert into public.foods (id, person_id, name) select gen_random_uuid(), $1, 'Zutat ' || n from generate_series(10, 21) n", [PERSON_A]);
    const foods = (await state.db.query<{ id: string }>("select id from public.foods order by name desc")).rows;
    await expect(saveRecipe({ id: RECIPE, name: "Viel", portions: "1", items: foods.map(({ id }) => ({ id: crypto.randomUUID(), food: id, amount: "1" })) })).rejects.toThrow(SAVED);
    expect(await logRecipe(ATTEMPT, RECIPE, "1", BERLIN)).toEqual({ done: true });
    expect((await getLog("2026-01-15")).map(({ name }) => name)).toEqual(Array.from({ length: 12 }, (_, at) => `Zutat ${21 - at}`));
  });

  test("der Eintrag gilt in der Zeitzone, in der gegessen wurde", async () => {
    await addRecipe();
    expect(await logRecipe(ATTEMPT, RECIPE, "1", "America/New_York", "2026-01-14")).toEqual({ done: true });
    expect(await log()).toMatchObject([1, 2].map(() => ({ occurred_at: new Date("2026-01-14T17:00:00Z"), time_zone: "America/New_York" })));
  });

  test("doppeltes Senden legt nichts doppelt an, ein neuer Versuch schon", async () => {
    await addRecipe();
    expect(await logRecipe(ATTEMPT, RECIPE, "1", BERLIN)).toEqual({ done: true });
    expect(await logRecipe(ATTEMPT, RECIPE, "1", BERLIN)).toEqual({ done: true });
    expect(await log()).toHaveLength(2);
    expect(await logRecipe(OTHER, RECIPE, "1", BERLIN)).toEqual({ done: true });
    expect(await log()).toHaveLength(4);
  });

  test("über 5000 g oder ml bei einer Zutat wird nichts gespeichert", async () => {
    await addRecipe();
    expect(await logRecipe(ATTEMPT, RECIPE, "33,2", BERLIN)).toEqual({ done: true });
    await state.db.exec("truncate public.food_log");
    expect(await logRecipe(ATTEMPT, RECIPE, "33,3", BERLIN)).toEqual({ error: "So viele Portionen gehen nicht: Eine Zutat käme über 5000 g oder ml." });
    expect(await log()).toEqual([]);
  });

  test("ein früherer Tag gilt um 12 Uhr am Ort, künftige Tage gehen nicht", async () => {
    await addRecipe();
    expect(await logRecipe(ATTEMPT, RECIPE, "1", BERLIN, "2026-01-14")).toEqual({ done: true });
    expect((await log()).map(({ occurred_at }) => occurred_at)).toEqual([new Date("2026-01-14T11:00:00Z"), new Date("2026-01-14T11:00:00Z")]);
    expect(await logRecipe(OTHER, RECIPE, "1", BERLIN, "2026-01-16")).toEqual({ error: "Dieser Tag hat noch nicht begonnen." });
  });

  test("ein fremdes oder gelöschtes Rezept lässt sich nicht eintragen, eine fremde Kennung überschreibt nichts", async () => {
    await addRecipe();
    expect(await logRecipe(ATTEMPT, RECIPE, "1", BERLIN)).toEqual({ done: true });
    const before = await log();
    state.person = PERSON_B;
    expect(await logRecipe(OTHER, RECIPE, "1", BERLIN)).toEqual({ error: "Das Rezept gibt es nicht mehr." });
    await addRecipe(PERSON_B, OTHER);
    expect(await logRecipe(ATTEMPT, OTHER, "1", BERLIN)).toEqual(RELOAD);
    expect(await deleteRecipeLog(ATTEMPT)).toEqual({ done: true });
    expect(await log()).toEqual(before);
  });

  test("jede Angabe wird geprüft", async () => {
    await addRecipe();
    expect(await logRecipe("1", RECIPE, "1", BERLIN)).toEqual(RELOAD);
    expect(await logRecipe(ATTEMPT, RECIPE, "1", "Mond/Krater")).toEqual(RELOAD);
    expect(await logRecipe(ATTEMPT, "kein-rezept", "1", BERLIN)).toEqual({ error: "Das Rezept gibt es nicht mehr." });
    expect(await logRecipe(ATTEMPT, RECIPE, "0,25", BERLIN)).toEqual({ error: "Gib 0,1 bis 50 Portionen ein, mit höchstens einer Stelle nach dem Komma." });
    expect(await logRecipe(ATTEMPT, RECIPE, "1", BERLIN, "2026-02-30")).toEqual(RELOAD);
    expect(await log()).toEqual([]);
  });

  test("alles löschen trifft nur die Zeilen dieses Eintrags", async () => {
    await addRecipe();
    expect(await logRecipe(ATTEMPT, RECIPE, "1", BERLIN)).toEqual({ done: true });
    expect(await logRecipe(OTHER, RECIPE, "1", BERLIN)).toEqual({ done: true });
    expect(await deleteRecipeLog(ATTEMPT)).toEqual({ done: true });
    expect(await deleteRecipeLog(ATTEMPT)).toEqual({ done: true });
    expect((await log()).map(({ recipe_log }) => recipe_log)).toEqual([OTHER, OTHER]);
    expect(await deleteRecipeLog("alles")).toEqual({ error: "Den Eintrag gibt es nicht mehr." });
  });
});

describe("Einkaufsliste", () => {
  test("hinzufügen, abhaken, Abgehaktes entfernen", async () => {
    expect(await addShopping(ATTEMPT, "  Birnen ")).toEqual({ done: true });
    expect(await addShopping(OTHER, "Zwiebeln")).toEqual({ done: true });
    expect(await setShoppingDone(ATTEMPT, true)).toEqual({ done: true });
    expect(await getShopping()).toEqual([
      { id: ATTEMPT, name: "Birnen", amount: null, unit: null, done: true },
      { id: OTHER, name: "Zwiebeln", amount: null, unit: null, done: false },
    ]);
    expect(await clearDone()).toEqual({ done: true });
    expect((await getShopping()).map(({ name }) => name)).toEqual(["Zwiebeln"]);
    expect(await setShoppingDone(OTHER, true)).toEqual({ done: true });
    expect(await setShoppingDone(OTHER, false)).toEqual({ done: true });
    expect(await getShopping()).toMatchObject([{ done: false }]);
  });

  test("doppeltes Senden legt nichts doppelt an, eine fremde Kennung überschreibt nichts", async () => {
    expect(await addShopping(ATTEMPT, "Äpfel")).toEqual({ done: true });
    expect(await addShopping(ATTEMPT, "Äpfel")).toEqual({ done: true });
    state.person = PERSON_B;
    expect(await addShopping(ATTEMPT, "Birnen")).toEqual(RELOAD);
    expect(await setShoppingDone(ATTEMPT, true)).toEqual({ error: "Das steht nicht mehr auf der Liste." });
    expect(await clearDone()).toEqual({ done: true });
    expect(await shopping()).toEqual([{ id: ATTEMPT, person_id: PERSON_A, name: "Äpfel", amount: null, unit: null, done: false }]);
  });

  test("höchstens 300 Einträge je Person, das Konto des anderen zählt nicht mit", async () => {
    await state.db.query("insert into public.shopping_items (id, person_id, name) select gen_random_uuid(), $1, 'Eintrag ' || n from generate_series(1, 299) n", [PERSON_A]);
    await state.db.query("insert into public.shopping_items (id, person_id, name) select gen_random_uuid(), $1, 'Eintrag ' || n from generate_series(1, 300) n", [PERSON_B]);
    expect(await addShopping(ATTEMPT, "Nummer 300")).toEqual({ done: true });
    expect(await addShopping(ATTEMPT, "Nummer 300")).toEqual({ done: true });
    expect(await addShopping(OTHER, "Nummer 301")).toEqual({ error: "Auf der Einkaufsliste ist kein Platz mehr. Möglich sind 300 Einträge." });
    expect(await getShopping()).toHaveLength(300);
  });

  test("ein Rezept legt je Zutat eine Zeile mit Menge und Einheit an, auch doppelt gesendet nur einmal", async () => {
    await addRecipe();
    expect(await shopRecipe(ATTEMPT, RECIPE, "3")).toEqual({ done: true });
    expect(await shopRecipe(ATTEMPT, RECIPE, "3")).toEqual({ done: true });
    expect((await shopping()).map(({ name, amount, unit, done }) => ({ name, amount, unit, done }))).toEqual([
      { name: "Haferflocken", amount: 120, unit: "g", done: false },
      { name: "Hafermilch", amount: 450.8, unit: "ml", done: false },
    ]);
    expect(await shopRecipe(OTHER, RECIPE, "100")).toEqual({ error: "Gib 0,1 bis 50 Portionen ein, mit höchstens einer Stelle nach dem Komma." });
    state.person = PERSON_B;
    expect(await shopRecipe(OTHER, RECIPE, "1")).toEqual({ error: "Das Rezept gibt es nicht mehr." });
  });

  test("passt ein Rezept nicht mehr ganz auf die Liste, kommt nichts davon dazu", async () => {
    await addRecipe();
    await state.db.query("insert into public.shopping_items (id, person_id, name) select gen_random_uuid(), $1, 'Eintrag ' || n from generate_series(1, 299) n", [PERSON_A]);
    expect(await shopRecipe(ATTEMPT, RECIPE, "1")).toEqual({ error: "Auf der Einkaufsliste ist kein Platz mehr. Möglich sind 300 Einträge." });
    expect(await getShopping()).toHaveLength(299);
  });

  test("falsche Eingaben werden gemeldet", async () => {
    expect(await addShopping(ATTEMPT, " ")).toEqual({ error: "Gib ein, was fehlt." });
    expect(await addShopping(ATTEMPT, "x".repeat(101))).toEqual({ error: "Das ist zu lang. Möglich sind 100 Zeichen." });
    expect(await addShopping("1", "Äpfel")).toEqual(RELOAD);
    expect(await setShoppingDone(ATTEMPT, "ja")).toEqual(RELOAD);
    expect(await setShoppingDone("1", true)).toEqual({ error: "Das steht nicht mehr auf der Liste." });
    expect(await shopping()).toEqual([]);
  });
});

test("jede Aktion braucht eine Anmeldung", async () => {
  state.person = "";
  for (const attempt of [
    () => saveRecipe({}), () => deleteRecipe(RECIPE), () => logRecipe(ATTEMPT, RECIPE, "1", BERLIN), () => deleteRecipeLog(ATTEMPT),
    () => addShopping(ATTEMPT, "Äpfel"), () => shopRecipe(ATTEMPT, RECIPE, "1"), () => setShoppingDone(ATTEMPT, true), () => clearDone(),
  ]) {
    await expect(attempt()).rejects.toThrow("NEXT_REDIRECT");
  }
});

// Lesende Anfragen wiederholt supabase-js bei 503, bis answerInTime nach vier Sekunden aufgibt.
test("bei einer Störung eine verständliche Meldung", { timeout: 30_000 }, async () => {
  state.broken = true;
  for (const attempt of [
    () => saveRecipe({ id: RECIPE, name: "Porridge", portions: "1", items: [{ id: ITEM_NEW, food: OATS, amount: "1" }] }), () => deleteRecipe(RECIPE),
    () => logRecipe(ATTEMPT, RECIPE, "1", BERLIN), () => deleteRecipeLog(ATTEMPT), () => addShopping(ATTEMPT, "Äpfel"),
    () => shopRecipe(ATTEMPT, RECIPE, "1"), () => setShoppingDone(ATTEMPT, true), () => clearDone(),
  ]) {
    expect(await attempt()).toEqual(FAILED);
  }
});
