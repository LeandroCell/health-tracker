import { describe, expect, test } from "vitest";
import type { Nutrients } from "../../ernaehrung/naehrwerte";
import { type Recipe, byRecipe, kcalText, parsePortions, parseRecipe, parseShoppingName, recipeDetail, recipeShares, scale, scaleRecipe } from "../../ernaehrung/rezept";

// Erfundene Rezepte, Produkte und Mengen.
const ID = "00000000-0000-4000-8000-0000000000d0";
const FOOD = "00000000-0000-4000-8000-0000000000f0";
const none: Nutrients = { kcal: null, fat: null, saturatedFat: null, carbohydrates: null, sugars: null, fiber: null, protein: null, salt: null };
const oats: Nutrients = { ...none, kcal: 370, protein: 13.5, fat: 7, carbohydrates: 58 };
const milk: Nutrients = { ...none, kcal: 46, protein: 1, fat: 1.5, carbohydrates: 6.5 };
const [ONE, TWO, THREE] = ["00000000-0000-4000-8000-0000000000c1", "00000000-0000-4000-8000-0000000000c2", "00000000-0000-4000-8000-0000000000c3"];
const RELOAD = "Lade die Seite neu und versuch es noch einmal.";

const recipe = (ingredients: Recipe["ingredients"], portions = 2): Recipe => ({ id: ID, name: "Porridge", portions, ingredients });

describe("parseRecipe", () => {
  const draft = { id: ID, name: "  Porridge ", portions: "2", items: [{ id: ONE, food: FOOD, amount: "80,5" }, { id: TWO, amount: "250" }] };

  test("liest Name, Portionen und Zutaten, Mengen wie im Tagesprotokoll", () => {
    expect(parseRecipe(draft)).toEqual({ recipe: { id: ID, name: "Porridge", portions: 2, items: [{ id: ONE, food: FOOD, amount: 80.5 }, { id: TWO, amount: 250 }] } });
  });

  test("40 Zutaten und 50 Portionen gehen", () => {
    const items = Array.from({ length: 40 }, () => ({ id: crypto.randomUUID(), food: FOOD, amount: "1" }));
    expect(parseRecipe({ ...draft, portions: "50", items })).toMatchObject({ recipe: { portions: 50, items: expect.any(Array) } });
  });

  test("jedes falsche Feld bekommt seine eigene Meldung", () => {
    expect(parseRecipe({ id: ID, name: " ", portions: "2,5", items: [{ id: ONE, food: "", amount: "1" }, { id: TWO, amount: "0" }, { id: THREE, food: FOOD, amount: "5000,1" }, { id: ID, food: 5, amount: "1" }] })).toEqual({
      errors: {
        name: "Gib einen Namen ein.",
        portions: "Gib eine ganze Zahl von 1 bis 50 ein.",
        food0: "Wähl ein Produkt.",
        amount1: "Gib eine Menge von 0,1 bis 5000 ein.",
        amount2: "Gib eine Menge von 0,1 bis 5000 ein.",
        food3: "Wähl ein Produkt.",
      },
    });
  });

  test.each([
    ["ohne Zutat", [], "Füg mindestens eine Zutat hinzu."],
    ["keine Liste", "Hafer", "Füg mindestens eine Zutat hinzu."],
    ["41 Zutaten", Array.from({ length: 41 }, () => ({ id: crypto.randomUUID(), food: FOOD, amount: "1" })), "Möglich sind höchstens 40 Zutaten."],
  ])("Zutaten: %s", (_, items, message) => {
    expect(parseRecipe({ ...draft, items })).toEqual({ errors: { items: message } });
  });

  test.each([
    ["0 Portionen", { portions: "0" }, { portions: "Gib eine ganze Zahl von 1 bis 50 ein." }],
    ["51 Portionen", { portions: "51" }, { portions: "Gib eine ganze Zahl von 1 bis 50 ein." }],
    ["Portionen leer", { portions: "" }, { portions: "Gib eine ganze Zahl von 1 bis 50 ein." }],
    ["Portionen als Zahl", { portions: 2 }, { portions: "Gib eine ganze Zahl von 1 bis 50 ein." }],
    ["Name zu lang", { name: "ü".repeat(101) }, { name: "Der Name ist zu lang. Möglich sind 100 Zeichen." }],
    ["keine Kennung", { id: "1" }, { id: RELOAD }],
    ["Zutat ohne Kennung", { items: [null] }, { id: RELOAD }],
    ["zwei Zutaten mit derselben Kennung", { items: [{ id: ONE, food: FOOD, amount: "1" }, { id: ONE, amount: "1" }] }, { id: RELOAD }],
  ])("Fehler: %s", (_, change, errors) => {
    expect(parseRecipe({ ...draft, ...change })).toEqual({ errors });
  });

  test("Werte, die nicht ins Formular gehören, fallen weg", () => {
    expect(parseRecipe({ ...draft, items: [{ id: ONE, food: FOOD, amount: "10", name: "Anders", kcal: 1 }], person_id: FOOD })).toEqual({
      recipe: { id: ID, name: "Porridge", portions: 2, items: [{ id: ONE, food: FOOD, amount: 10 }] },
    });
  });
});

describe("parsePortions", () => {
  test.each([["1", 1], ["0,5", 0.5], ["1.5", 1.5], [" 50 ", 50], ["0,1", 0.1]])("%s", (input, portions) => {
    expect(parsePortions(input)).toEqual({ portions });
  });

  test.each([["leer", ""], ["0", "0"], ["zwei Stellen", "0,25"], ["über 50", "50,1"], ["Text", "zwei"], ["keine Zeichenkette", 1]])("Fehler: %s", (_, input) => {
    expect(parsePortions(input)).toEqual({ error: "Gib 0,1 bis 50 Portionen ein, mit höchstens einer Stelle nach dem Komma." });
  });
});

describe("scale", () => {
  test.each([
    ["eine von zwei Portionen", 120, 2, 1, 60],
    ["alle Portionen", 333.3, 3, 3, 333.3],
    ["auf 0,1 gerundet", 100, 3, 1, 33.3],
    ["kleine Mengen gerundet", 0.5, 2, 0.5, 0.1],
    ["nie 0", 0.1, 50, 0.1, 0.1],
    ["mehr Portionen als im Rezept", 250, 1, 2.5, 625],
  ])("%s", (_, amount, portions, eaten, result) => {
    expect(scale(amount, portions, eaten)).toBe(result);
  });
});

describe("scaleRecipe", () => {
  test("jede Zutat auf die gegessenen Portionen, Name, Einheit und Nährwerte bleiben", () => {
    expect(scaleRecipe(recipe([{ id: ONE, name: "Hafer", amount: 80, unit: "g", nutrients: oats }, { id: TWO, name: "Milch", amount: 300, unit: "ml", nutrients: milk }]), 1.5)).toEqual([
      { id: ONE, name: "Hafer", amount: 60, unit: "g", nutrients: oats },
      { id: TWO, name: "Milch", amount: 225, unit: "ml", nutrients: milk },
    ]);
  });

  test("über 5000 bei einer Zutat gilt keine", () => {
    const items = [{ id: ONE, name: "Hafer", amount: 80, unit: "g" as const, nutrients: oats }, { id: TWO, name: "Wasser", amount: 2500, unit: "ml" as const, nutrients: none }];
    expect(scaleRecipe(recipe(items, 1), 2)).toHaveLength(2);
    expect(scaleRecipe(recipe(items, 1), 2.1)).toEqual({ error: "So viele Portionen gehen nicht: Eine Zutat käme über 5000 g oder ml." });
  });
});

describe("Texte", () => {
  test("kcal mit „mindestens“, wenn Angaben fehlen, und ohne Zahl, wenn alle fehlen", () => {
    expect(kcalText({ value: 420.4, missing: 0 })).toBe("420 kcal");
    expect(kcalText({ value: 1234.5, missing: 1 }, " je Portion")).toBe("mindestens 1.235 kcal je Portion");
    expect(kcalText({ value: null, missing: 2 }, " je Portion")).toBe("kcal: keine Angabe");
  });

  test("ein Rezept nennt seine Zutaten und die kcal je Portion", () => {
    const full = recipe([{ id: ONE, name: "Hafer", amount: 80, unit: "g", nutrients: oats }, { id: TWO, name: "Milch", amount: 300, unit: "ml", nutrients: milk }]);
    expect(recipeDetail(full)).toBe("2 Zutaten, 217 kcal je Portion");
    expect(recipeDetail(recipe([{ id: ONE, name: "Hafer", amount: 80, unit: "g", nutrients: oats }, { id: TWO, name: "Zimt", amount: 2, unit: "g", nutrients: none }], 1))).toBe("2 Zutaten, mindestens 296 kcal je Portion");
    expect(recipeDetail(recipe([{ id: TWO, name: "Zimt", amount: 2, unit: "g", nutrients: none }], 1))).toBe("1 Zutat, kcal: keine Angabe");
  });

  test("die Anteile der Scheibe kommen aus allen Zutaten, Unbekanntes zählt nicht", () => {
    expect(recipeShares([{ amount: 100, nutrients: { ...none, protein: 10, fat: 0, carbohydrates: 0 } }, { amount: 200, nutrients: { ...none, protein: 0, fat: 5, carbohydrates: 10 } }])).toEqual({ protein: 0.25, fat: 0.25, carbohydrates: 0.5 });
    // Fehlt einer Zutat nur eine Angabe, wäre die Aufteilung falsch.
    expect(recipeShares([{ amount: 100, nutrients: oats }, { amount: 200, nutrients: { ...milk, fat: null } }])).toBeNull();
    expect(recipeShares([{ amount: 2, nutrients: none }])).toBeNull();
  });
});

describe("parseShoppingName", () => {
  test("ohne Steuerzeichen und doppelten Leerraum", () => {
    expect(parseShoppingName("  Hafer\u202e  milch ")).toEqual({ name: "Hafer milch" });
    expect(parseShoppingName("ü".repeat(100))).toEqual({ name: "ü".repeat(100) });
  });

  test.each([["leer", "  "], ["kein Text", 5]])("Fehler: %s", (_, input) => {
    expect(parseShoppingName(input)).toEqual({ error: "Gib ein, was fehlt." });
  });

  test("zu lang", () => {
    expect(parseShoppingName("x".repeat(101))).toEqual({ error: "Das ist zu lang. Möglich sind 100 Zeichen." });
  });
});

describe("byRecipe", () => {
  const entry = (id: string, recipe: string | null = null, recipeLog: string | null = null) => ({ id, recipe, recipeLog });

  test("Zeilen eines eingetragenen Rezepts stehen zusammen an der Stelle der ersten, die übrigen bleiben einzeln", () => {
    const list = [entry("a"), entry("b", "Porridge", "1"), entry("c"), entry("d", "Porridge", "2"), entry("e", "Porridge", "1")];
    expect(byRecipe(list)).toEqual([
      entry("a"),
      { recipeLog: "1", name: "Porridge", entries: [list[1], list[4]] },
      entry("c"),
      { recipeLog: "2", name: "Porridge", entries: [list[3]] },
    ]);
  });

  test("ohne Rezepte bleibt alles, wie es ist", () => {
    const list = [entry("a"), entry("b")];
    expect(byRecipe(list)).toEqual(list);
  });
});
