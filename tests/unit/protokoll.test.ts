import { describe, expect, test } from "vitest";
import type { Nutrients } from "../../ernaehrung/naehrwerte";
import { compare, macroShares, onDay, parseAmount, parseGoals, portion, sumDay } from "../../ernaehrung/protokoll";

// Erfundene Werte.
const none: Nutrients = { kcal: null, fat: null, saturatedFat: null, carbohydrates: null, sugars: null, fiber: null, protein: null, salt: null };
const muesli: Nutrients = { kcal: 372.5, fat: 6.2, saturatedFat: 1.1, carbohydrates: 58, sugars: 12.25, fiber: 9, protein: 11.4, salt: null };

describe("parseAmount", () => {
  test.each([
    ["ganze Zahl", "150", 150],
    ["Komma", "12,5", 12.5],
    ["Punkt", "12.5", 12.5],
    ["Leerraum drumherum", " 80 ", 80],
    ["gerundet auf eine Stelle", "0,25", 0.3],
    ["abgerundet", "0,24", 0.2],
    ["kleinste Menge", "0,1", 0.1],
    ["Grenze erlaubt", "5000", 5000],
  ])("%s", (_, input, amount) => {
    expect(parseAmount(input)).toEqual({ amount });
  });

  test.each([
    ["leer", ""],
    ["nur Leerraum", "  "],
    ["null", "0"],
    ["auf null gerundet", "0,04"],
    ["zu viel", "5000,1"],
    ["negativ", "-5"],
    ["Text", "viel"],
    ["Hochzahl", "1e3"],
    ["kein Text", 12],
  ])("Fehler: %s", (_, input) => {
    expect(parseAmount(input)).toEqual({ error: "Gib eine Menge von 0,1 bis 5000 ein." });
  });
});

describe("portion", () => {
  test("rechnet je 100 auf die Menge um, unbekannt bleibt unbekannt", () => {
    expect(portion(muesli, 50)).toEqual({
      kcal: 186.25, fat: 3.1, saturatedFat: 0.55, carbohydrates: 29, sugars: 6.125, fiber: 4.5, protein: 5.7, salt: null,
    });
  });

  test("rundet nicht", () => {
    expect(portion({ ...none, kcal: 333 }, 33.3).kcal).toBeCloseTo(110.889, 10);
  });
});

describe("sumDay", () => {
  test("leerer Tag: nichts bekannt, nichts fehlt", () => {
    expect(sumDay([]).kcal).toEqual({ value: null, missing: 0 });
  });

  test("summiert bekannte Werte und zählt fehlende", () => {
    const day = sumDay([{ ...none, kcal: 100, salt: 0.5 }, { ...none, kcal: 50.5 }, none]);
    expect(day.kcal).toEqual({ value: 150.5, missing: 1 });
    expect(day.salt).toEqual({ value: 0.5, missing: 2 });
    expect(day.fat).toEqual({ value: null, missing: 3 });
  });

  test("eine 0 ist bekannt", () => {
    expect(sumDay([{ ...none, fat: 0 }, none]).fat).toEqual({ value: 0, missing: 1 });
  });

  test("keine sichtbaren Rechenfehler", () => {
    expect(sumDay([{ ...none, fat: 0.1 }, { ...none, fat: 0.2 }]).fat.value).toBe(0.3);
  });

  test("Reihenfolge egal", () => {
    const values = [0.1, 0.7, 1e-7, 3.3, 0.2, 1234.56].map((fat) => ({ ...none, fat }));
    expect(sumDay([...values].reverse()).fat).toEqual(sumDay(values).fat);
    expect(sumDay([values[2]!, values[0]!, values[5]!, values[1]!, values[4]!, values[3]!]).fat).toEqual(sumDay(values).fat);
  });
});

describe("onDay", () => {
  const berlin = "Europe/Berlin";
  const york = "America/New_York";

  test("Mitternacht gehört zum neuen Tag", () => {
    const items = [
      { id: 1, occurredAt: "2026-01-14T22:59:59Z", timeZone: berlin }, // 23:59:59 am 14.
      { id: 2, occurredAt: "2026-01-14T23:00:00Z", timeZone: berlin }, // 00:00 am 15.
      { id: 3, occurredAt: new Date("2026-01-15T22:59:00Z"), timeZone: berlin }, // 23:59 am 15.
      { id: 4, occurredAt: "2026-01-15T23:00:00Z", timeZone: berlin }, // 00:00 am 16.
    ];
    expect(onDay(items, "2026-01-15").map((item) => item.id)).toEqual([2, 3]);
  });

  test("jeder Eintrag an seinem Ort", () => {
    const items = [
      { id: 1, occurredAt: "2026-01-16T02:00:00Z", timeZone: york }, // 21:00 am 15. in New York
      { id: 2, occurredAt: "2026-01-16T02:00:00Z", timeZone: berlin }, // 03:00 am 16. in Berlin
      { id: 3, occurredAt: "2026-01-15T04:30:00Z", timeZone: york }, // 23:30 am 14. in New York
    ];
    expect(onDay(items, "2026-01-15").map((item) => item.id)).toEqual([1]);
  });

  test("Zeitumstellung im Frühjahr: Tag mit 23 Stunden", () => {
    const items = [
      { id: 1, occurredAt: "2026-03-28T23:00:00Z", timeZone: berlin }, // 00:00 am 29.
      { id: 2, occurredAt: "2026-03-29T01:00:00Z", timeZone: berlin }, // 03:00 Sommerzeit
      { id: 3, occurredAt: "2026-03-29T21:59:00Z", timeZone: berlin }, // 23:59 am 29.
      { id: 4, occurredAt: "2026-03-29T22:00:00Z", timeZone: berlin }, // 00:00 am 30.
    ];
    expect(onDay(items, "2026-03-29").map((item) => item.id)).toEqual([1, 2, 3]);
  });

  test("Zeitumstellung im Herbst: Tag mit 25 Stunden", () => {
    const items = [
      { id: 1, occurredAt: "2026-10-24T22:00:00Z", timeZone: berlin }, // 00:00 am 25.
      { id: 2, occurredAt: "2026-10-25T00:30:00Z", timeZone: berlin }, // erste 02:30
      { id: 3, occurredAt: "2026-10-25T01:30:00Z", timeZone: berlin }, // zweite 02:30
      { id: 4, occurredAt: "2026-10-25T22:59:00Z", timeZone: berlin }, // 23:59 am 25.
      { id: 5, occurredAt: "2026-10-25T23:00:00Z", timeZone: berlin }, // 00:00 am 26.
    ];
    expect(onDay(items, "2026-10-25").map((item) => item.id)).toEqual([1, 2, 3, 4]);
  });
});

describe("parseGoals", () => {
  const blank = { kcal: "", protein: "", fat: "", carbohydrates: "", water: "" };

  test("leer heißt kein Ziel", () => {
    expect(parseGoals(blank)).toEqual({ goals: { kcal: null, protein: null, fat: null, carbohydrates: null, water: null } });
  });

  test("ganze Zahlen, Grenzen erlaubt", () => {
    expect(parseGoals({ kcal: " 20000 ", protein: "1", fat: "2000", carbohydrates: "250", water: "1" })).toEqual({
      goals: { kcal: 20000, protein: 1, fat: 2000, carbohydrates: 250, water: 1 },
    });
  });

  test("fehlende Felder heißen kein Ziel", () => {
    expect(parseGoals({ kcal: "1800" })).toEqual({ goals: { kcal: 1800, protein: null, fat: null, carbohydrates: null, water: null } });
  });

  test("Fehlertext je Feld", () => {
    expect(parseGoals({ kcal: "0", protein: "2001", fat: "12,5", carbohydrates: "-1", water: "20001" })).toEqual({
      errors: {
        kcal: "Gib eine ganze Zahl von 1 bis 20000 ein.",
        protein: "Gib eine ganze Zahl von 1 bis 2000 ein.",
        fat: "Gib eine ganze Zahl von 1 bis 2000 ein.",
        carbohydrates: "Gib eine ganze Zahl von 1 bis 2000 ein.",
        water: "Gib eine ganze Zahl von 1 bis 20000 ein.",
      },
    });
  });

  test.each([["Hochzahl", "1e3"], ["Punkt", "1.5"], ["kein Text", 1800], ["Text", "viel"]])("Fehler: %s", (_, kcal) => {
    expect(parseGoals({ ...blank, kcal })).toEqual({ errors: { kcal: "Gib eine ganze Zahl von 1 bis 20000 ein." } });
  });

  test("kein Objekt", () => {
    expect(parseGoals(null)).toEqual({ goals: { kcal: null, protein: null, fat: null, carbohydrates: null, water: null } });
  });
});

describe("compare", () => {
  test("ohne Ziel oder ohne Wert nichts", () => {
    expect(compare(1200, null)).toBeNull();
    expect(compare(null, 2000)).toBeNull();
  });

  test("unter dem Ziel", () => {
    expect(compare(500, 2000)).toEqual({ share: 0.25, left: 1500 });
  });

  test("über dem Ziel", () => {
    expect(compare(2500, 2000)).toEqual({ share: 1.25, left: -500 });
  });

  test("0 ist ein Wert", () => {
    expect(compare(0, 2000)).toEqual({ share: 0, left: 2000 });
  });
});

describe("macroShares", () => {
  const none = { kcal: null, fat: null, saturatedFat: null, carbohydrates: null, sugars: null, fiber: null, protein: null, salt: null };

  test("teilt nach Gramm auf", () => {
    expect(macroShares({ protein: 25, fat: 15, carbohydrates: 60 })).toEqual({ protein: 0.25, fat: 0.15, carbohydrates: 0.6 });
  });

  test("fehlt eine Angabe, gibt es keine Aufteilung: Sonst sähe unbekannt aus wie 0", () => {
    expect(macroShares({ ...none, protein: 5, carbohydrates: 15 })).toBeNull();
    expect(macroShares({ protein: 5, fat: 0, carbohydrates: 15 })).toEqual({ protein: 0.25, fat: 0, carbohydrates: 0.75 });
  });

  test("ohne bekannte Gramm gibt es keine Aufteilung", () => {
    expect(macroShares(none)).toBeNull();
    expect(macroShares({ protein: 0, fat: 0, carbohydrates: 0 })).toBeNull();
  });
});
