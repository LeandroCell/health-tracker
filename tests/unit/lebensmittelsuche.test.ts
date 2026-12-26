import { describe, expect, test } from "vitest";
import list from "../../ernaehrung/grundlebensmittel.json";
import { heard, sound } from "../../ernaehrung/klang";
import { type BaseRow, MEANT, brandQuery, dayPart, prepare, searchBase, toBrandHits, toInstantOf } from "../../ernaehrung/suchen";

const index = prepare(list as BaseRow[]);
const names = (query: string) => searchBase(index, query).foods.map(({ name }) => name);

describe("Grundlebensmittel", () => {
  test("sind vollständig und plausibel", () => {
    expect(list).toHaveLength(7140);
    for (const [code, name, kcal, ...grams] of list as BaseRow[]) {
      expect(code, name).toMatch(/^[A-Z][A-Z0-9]{6}$/);
      expect(kcal, name).toBeGreaterThanOrEqual(0);
      expect(kcal, name).toBeLessThanOrEqual(900);
      for (const value of grams) if (value !== null) expect(value >= 0 && value <= 100, name).toBe(true);
    }
  });

  test("ein Wort findet auch getrennt Geschriebenes", () => {
    expect(names("hähnchenbrustfilet")[0]).toBe("Hähnchen Brustfilet, roh");
    expect(names("Haferflocken")[0]).toBe("Hafer Flocken");
    expect(names("magerquark")[0]).toMatch(/Magerquark/);
  });

  test("ganze Wörter stehen vor Wortteilen", () => {
    expect(names("reis")[0]).toMatch(/^Reis\b/);
    expect(names("apfel")[0]).toMatch(/^Apfel\b/);
    expect(names("banane")[0]).toMatch(/^Banane\b/);
  });

  test("Alltagswörter finden, was gemeint ist", () => {
    const codes = new Set((list as BaseRow[]).map(([code]) => code));
    for (const [word, meant] of Object.entries(MEANT)) for (const code of meant) expect(codes.has(code), `${word} ${code}`).toBe(true);
    expect(names("Milch")[0]).toMatch(/^Vollmilch frisch/);
    expect(names("Ei")[0]).toBe("Hühnerei roh");
    expect(names("Käse")[0]).toMatch(/^Gouda/);
    expect(new Set(names("reis")).size).toBe(names("reis").length);
  });

  test("Innereien und Mehl drängeln sich nicht vor, lassen sich aber suchen", () => {
    for (const query of ["hähnchen", "reis", "rind", "schwein"]) expect(names(query).slice(0, 4).join(), query).not.toMatch(/Herz|Leber,|Magen|Innereien|Mehl|Hirn|Niere/);
    expect(names("hähnchen herz")[0]).toMatch(/^Hähnchen Herz/);
    expect(names("reismehl")[0]).toMatch(/^Reis Mehl/);
  });

  test("Tippfehler, Umlaute und Reihenfolge", () => {
    for (const query of ["hänchenbrustfilet", "hahnchenbrustfilet", "brustfilet hähnchen", "HÄHNCHEN  brustfilet"]) expect(names(query), query).toContain("Hähnchen Brustfilet, roh");
  });

  test("Mehrzahl findet das einfache Lebensmittel", () => {
    for (const [query, name] of [["tomaten", /^Tomate\b/], ["kartoffeln", /^Kartoffel\b/], ["bananen", /^Banane\b/], ["gurken", /^Gurke\b/], ["äpfel", /^Apfel\b/], ["zwiebeln", /^Speisezwiebel/], ["schinken", /Kochschinken/]] as const) expect(names(query)[0], query).toMatch(name);
  });

  test("ähnlich Klingendes wird gefunden und als ähnlich gekennzeichnet", () => {
    for (const [query, name] of [["spageti", /Spaghetti|Teigwaren/], ["zukini", /Zucchini/], ["brokoli", /Broccoli/], ["tomatten", /^Tomate\b/], ["lax", /^Lachs/], ["jogurt", /Joghurt/], ["majonese", /Mayonnaise/], ["mozarela", /Mozzarella/], ["kola", /Cola/], ["bannane", /Banane/], ["mozarela", /^Mozzarella mind/]] as const) {
      const { foods, similar } = searchBase(index, query);
      expect(foods[0]?.name, query).toMatch(name);
      expect(similar, query).toBe(true);
    }
    expect(searchBase(index, "banane").similar).toBe(false);
    // Lieber nichts als Unsinn: Diese Marken stehen nicht in der amtlichen Liste.
    for (const query of ["nutela", "hariebo", "riter sport"]) expect(names(query), query).toEqual([]);
  });

  test("zu kurz, leer oder unbekannt ergibt nichts, Sonderzeichen stören nicht", () => {
    for (const query of ["", " ", "a", "xqzwvk", "(((", ".*", "\\"]) expect(names(query), query).toEqual([]);
    expect(names("reis (*")[0]).toMatch(/^Reis\b/);
    expect(names("milch").length).toBeLessThanOrEqual(12);
  });
});

describe("Marken", () => {
  test("die Abfrage enthält nur Buchstaben und Ziffern und sucht in Deutschland", () => {
    expect(brandQuery("  Ja! Magerquark ")).toBe('Ja Magerquark AND countries:"en:germany"');
    expect(brandQuery('x" OR code:1')).toBe('x code 1 AND countries:"en:germany"');
    expect(brandQuery("AND not Milch")).toBe('Milch AND countries:"en:germany"');
    expect(brandQuery("Ja! Magerquark", "world")).toBe("Ja Magerquark");
    expect(brandQuery("Ja! Magerquark", "some")).toBe('(Ja OR Magerquark) AND countries:"en:germany"');
    expect(brandQuery("Magerquark", "some")).toBeNull();
    expect(brandQuery("ab")).toBeNull();
    expect(brandQuery("!!!")).toBeNull();
  });

  test("ähnliche Schreibweise und gleicher Klang", () => {
    expect(brandQuery("milcka", "similar")).toBe('(milcka~2 OR milka) AND countries:"en:germany"');
    expect(brandQuery("ja quark", "similar")).toBe('ja quark~1 AND countries:"en:germany"');
    expect(sound("filadelfia")).toBe(sound("philadelphia"));
    expect(["filadelfia", "nutela", "ferero", "hariebo", "ermann", "kreuter"].map(heard)).toEqual(["philadelphia", "nutella", "ferrero", "haribo", "ehrmann", "kreuter"]);
  });

  const hit = (changes: object = {}) => ({ code: "2001234567893", product_name: "Haferkekse", brands: ["xx:muster-baeckerei"], nutriments: { "energy-kcal_100g": 452, proteins_100g: 7.9, fat_100g: 18.5, carbohydrates_100g: 62 }, ...changes });

  test("liest Name, Marke und Nährwerte", () => {
    expect(toBrandHits({ hits: [hit()] })).toEqual([{ code: "2001234567893", name: "Haferkekse", brand: "Muster Baeckerei", kcal: 452, protein: 7.9, fat: 18.5, carbohydrates: 62 }]);
  });

  test("ohne kcal nach hinten, doppelte und unbrauchbare fallen weg", () => {
    const hits = toBrandHits({ hits: [
      hit({ code: "2009876543213", product_name: "Ohne Werte", nutriments: {} }), hit(), hit({ code: "2005550001116" }),
      hit({ code: "123" }), hit({ product_name: "  " }), hit({ code: "2005550002229", product_name: "Quatsch", nutriments: { "energy-kcal_100g": 4000, fat_100g: "viel" } }), null, 5,
    ] });
    expect(hits!.map(({ name, kcal }) => [name, kcal])).toEqual([["Haferkekse", 452], ["Ohne Werte", null], ["Quatsch", null]]);
  });

  test("eine andere Form ist eine Störung, kein leeres Ergebnis", () => {
    for (const answer of [null, {}, { hits: "nein" }, []]) expect(toBrandHits(answer)).toBeNull();
    expect(toBrandHits({ hits: [] })).toEqual([]);
  });
});

describe("Tageszeiten", () => {
  test("Grenzen", () => {
    expect(["00:00", "10:59", "11:00", "14:59", "15:00", "17:59", "18:00", "23:59"].map((time) => dayPart(`2026-01-15T${time}`)))
      .toEqual(["morning", "morning", "noon", "noon", "afternoon", "afternoon", "evening", "evening"]);
  });
  test("passt die Tageszeit zu jetzt, gilt jetzt, sonst ihre feste Uhrzeit", () => {
    expect(toInstantOf("evening", "2026-01-15", "Europe/Berlin", new Date("2026-01-15T18:20:00Z"))).toBe("2026-01-15T18:20:00.000Z");
    expect(toInstantOf("morning", "2026-01-15", "Europe/Berlin", new Date("2026-01-15T18:20:00Z"))).toBe("2026-01-15T07:00:00.000Z");
    expect(toInstantOf("noon", "2026-07-14", "Europe/Berlin", new Date("2026-07-15T10:20:00Z"))).toBe("2026-07-14T10:30:00.000Z");
    // Jede feste Uhrzeit liegt in ihrer eigenen Tageszeit, auch am Tag der Zeitumstellung.
    for (const part of ["morning", "noon", "afternoon", "evening"] as const)
      expect(toInstantOf(part, "2026-03-29", "Europe/Berlin", new Date("2026-04-01T10:00:00Z"))).toMatch(/^2026-03-29T/);
  });
});
