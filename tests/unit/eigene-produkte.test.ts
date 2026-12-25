import { expect, test } from "vitest";
import { type FoodDraft, type FoodRow, emptyDraft, ownFood, parseFood, toDraft } from "../../ernaehrung/eigene";

// Erfundene Produkte. Nummern aus dem Bereich 200, den der Handel nur intern vergibt.
const ID = "00000000-0000-4000-8000-0000000000f0";
const draft: FoodDraft = { ...emptyDraft(ID), name: "Hafermüsli" };
const parse = (change: Partial<Record<keyof FoodDraft, unknown>>) => parseFood({ ...draft, ...change });
const row: FoodRow = {
  id: ID, code: "2001234567893", name: "Hafermüsli", brand: "Hofladen", unit: "g",
  kcal: 372.5, fat: 6.2, saturated_fat: 1.1, carbohydrates: 58, sugars: 12.25, fiber: 9, protein: 11.4, salt: 0.05,
};

test("nur ein Name: alles andere ist unbekannt, nie 0", () => {
  expect(parse({})).toEqual({
    row: { id: ID, code: null, name: "Hafermüsli", brand: null, unit: "g", kcal: null, fat: null, saturated_fat: null, carbohydrates: null, sugars: null, fiber: null, protein: null, salt: null },
  });
});

test("alles ausgefüllt, mit Komma oder Punkt", () => {
  expect(parse({
    code: " 200 1234 567893 ", name: "  Hafer   müsli ", brand: " Hofladen ", unit: "ml",
    kcal: "372,5", fat: "6.2", saturatedFat: "1,1", carbohydrates: "58", sugars: "12,25", fiber: "9", protein: "11,4", salt: "0,05",
  })).toEqual({ row: { ...row, name: "Hafer müsli", unit: "ml" } });
});

test("eine eingetippte 0 bleibt 0", () => {
  expect(parse({ fat: "0", sugars: "0,0" })).toMatchObject({ row: { fat: 0, sugars: 0, kcal: null } });
});

test("UPC-A wird wie beim Scannen zu EAN-13", () => {
  expect(parse({ code: "036000291452" })).toMatchObject({ row: { code: "0036000291452" } });
});

test.each([
  ["kcal auf eine Stelle", { kcal: "100,25" }, { kcal: 100.3 }],
  ["kcal abgerundet", { kcal: "100,24" }, { kcal: 100.2 }],
  ["Gramm auf zwei Stellen", { salt: "1,005" }, { salt: 1.01 }],
  ["Gramm knapp unter der Grenze", { protein: "99,994" }, { protein: 99.99 }],
  ["Gramm auf die Grenze gerundet", { protein: "99,995" }, { protein: 100 }],
  ["ein Punkt ist ein Komma", { fat: "1.234" }, { fat: 1.23 }],
  ["Grenzen sind erlaubt", { kcal: "900", fat: "100", fiber: "0" }, { kcal: 900, fat: 100, fiber: 0 }],
])("runden: %s", (_, change, expected) => {
  expect(parse(change)).toMatchObject({ row: expected });
});

test.each([
  ["Name fehlt", { name: "  " }, "name", "Gib einen Namen ein."],
  ["Name zu lang", { name: "ü".repeat(101) }, "name", "Der Name ist zu lang. Möglich sind 100 Zeichen."],
  ["Marke zu lang", { brand: "x".repeat(101) }, "brand", "Die Marke ist zu lang. Möglich sind 100 Zeichen."],
  ["falsche Prüfziffer", { code: "2001234567894" }, "code", "Die Prüfziffer stimmt nicht. Sieh dir die Nummer noch einmal an."],
  ["zu kurze Nummer", { code: "123" }, "code", "Die Nummer hat 8, 12, 13 oder 14 Ziffern."],
  ["andere Einheit", { unit: "kg" }, "unit", "Wähl g oder ml."],
  ["zu viele kcal", { kcal: "901" }, "kcal", "Gib eine Zahl von 0 bis 900 ein."],
  ["mehr als 100 g", { fat: "100,01" }, "fat", "Gib eine Zahl von 0 bis 100 ein."],
  ["gerundet über der Grenze", { kcal: "900,05" }, "kcal", "Gib eine Zahl von 0 bis 900 ein."],
  ["negativ", { salt: "-1" }, "salt", "Gib eine Zahl von 0 bis 100 ein."],
  ["Minuszeichen", { salt: "−1" }, "salt", "Gib eine Zahl von 0 bis 100 ein."],
  ["Hochzahl", { kcal: "1e3" }, "kcal", "Gib eine Zahl von 0 bis 900 ein."],
  ["kleine Hochzahl", { fat: "1e1" }, "fat", "Gib eine Zahl von 0 bis 100 ein."],
  ["Tausenderpunkt", { kcal: "1.234,5" }, "kcal", "Gib eine Zahl von 0 bis 900 ein."],
  ["Komma ohne Ziffer davor", { fat: ",5" }, "fat", "Gib eine Zahl von 0 bis 100 ein."],
  ["Text", { protein: "viel" }, "protein", "Gib eine Zahl von 0 bis 100 ein."],
  ["Unendlich", { protein: "Infinity" }, "protein", "Gib eine Zahl von 0 bis 100 ein."],
  ["keine Zahl", { protein: "NaN" }, "protein", "Gib eine Zahl von 0 bis 100 ein."],
  ["Zahl statt Text", { protein: 5 }, "protein", "Gib eine Zahl von 0 bis 100 ein."],
  ["gesättigte Fette über dem Fett", { fat: "2", saturatedFat: "2,5" }, "saturatedFat", "Kann nicht mehr sein als Fett."],
  ["Zucker über den Kohlenhydraten", { carbohydrates: "10", sugars: "10,01" }, "sugars", "Kann nicht mehr sein als Kohlenhydrate."],
])("abgelehnt: %s", (_, change, field, message) => {
  expect(parse(change)).toEqual({ errors: { [field]: message } });
});

test("jedes falsche Feld bekommt seine eigene Meldung", () => {
  expect(parse({ name: "", kcal: "abc", salt: "200" })).toEqual({
    errors: { name: "Gib einen Namen ein.", kcal: "Gib eine Zahl von 0 bis 900 ein.", salt: "Gib eine Zahl von 0 bis 100 ein." },
  });
});

test("ein Teil gleich dem Ganzen ist möglich, ein Teil ohne das Ganze auch", () => {
  expect(parse({ fat: "2", saturatedFat: "2", sugars: "5" })).toMatchObject({ row: { fat: 2, saturated_fat: 2, carbohydrates: null, sugars: 5 } });
});

test("ohne gültige Kennung geht nichts", () => {
  expect(parse({ id: "1" })).toEqual({ errors: { id: "Lade die Seite neu und versuch es noch einmal." } });
  expect(parseFood(null)).toMatchObject({ errors: { id: expect.any(String) } });
});

test("Text ohne NUL und ohne Steuerzeichen", () => {
  expect(parse({ name: "Hafer\0\u202emüsli", brand: "\n\t" })).toMatchObject({ row: { name: "Hafermüsli", brand: null } });
});

test("Zeile zurück ins Formular und wieder heraus ergibt dieselbe Zeile", () => {
  const form = toDraft(row);
  expect(form).toMatchObject({ kcal: "372,5", sugars: "12,25", salt: "0,05", brand: "Hofladen", code: "2001234567893" });
  expect(parseFood(form)).toEqual({ row });
  expect(toDraft({ ...row, code: null, brand: null, kcal: null })).toMatchObject({ code: "", brand: "", kcal: "" });
});

test("ein eigenes Produkt sieht aus wie eines von Open Food Facts", () => {
  expect(ownFood({ ...row, code: "2001234567893", unit: "ml" })).toEqual({
    code: "2001234567893", name: "Hafermüsli", brand: "Hofladen", basis: "je 100 ml",
    nutrients: { kcal: 372.5, fat: 6.2, saturatedFat: 1.1, carbohydrates: 58, sugars: 12.25, fiber: 9, protein: 11.4, salt: 0.05 },
  });
});
