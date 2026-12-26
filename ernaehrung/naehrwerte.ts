/** Nährwerte je 100 g oder 100 ml. Gramm, außer `kcal`. Fehlt ein Wert, ist er null, nie 0. */
export type Nutrients = {
  kcal: number | null;
  fat: number | null;
  saturatedFat: number | null;
  carbohydrates: number | null;
  sugars: number | null;
  fiber: number | null;
  protein: number | null;
  salt: number | null;
};

export type Food = { code: string; name: string | null; brand: string | null; basis: string; nutrients: Nutrients };

export type Lookup = { kind: "found"; food: Food } | { kind: "unknown" } | { kind: "busy" } | { kind: "broken" };

/** Ergebnis der Suche: `own` hat die Person selbst angelegt, mit Kennung und Einheit zum Eintragen. `off` kommt von Open Food Facts. */
export type Answer = Exclude<Lookup, { kind: "found" }> | { kind: "found"; food: Food; source: "off" } | { kind: "found"; food: Food; source: "own"; id: string; unit: "g" | "ml" } | { kind: "failed"; error: string };

const KJ_PER_KCAL = 4.184;
const MAX_TEXT = 200;

type Data = Record<string, unknown>;

const isData = (value: unknown): value is Data => typeof value === "object" && value !== null && !Array.isArray(value);
const field = (data: unknown, key: string) => (isData(data) && Object.hasOwn(data, key) ? data[key] : undefined);

/** Ohne Steuer- und Richtungszeichen, Leerraum zusammengefasst, höchstens 200 Zeichen. */
export function cleanText(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, (match) => (/\s/.test(match) ? " " : "")).replace(/\s+/g, " ").trim();
  return text ? Array.from(text).slice(0, MAX_TEXT).join("").trim() : null;
}

/** Ein Wert in der erwarteten Einheit. Fehlt die Einheit, gilt die von Open Food Facts vereinheitlichte. */
function amount(nutrients: unknown, key: string, unit: string) {
  const entry = field(nutrients, key);
  const value = field(entry, "value");
  const given = field(entry, "unit");
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  // Open Food Facts schätzt fehlende Werte aus den Zutaten, und „<0,5“ ist nur eine Grenze. Beides steht nicht als Zahl auf der Packung.
  const modifier = field(entry, "modifier");
  if (field(entry, "source") === "estimate" || modifier === "<" || modifier === ">") return null;
  if (given !== undefined && (typeof given !== "string" || given.toLowerCase() !== unit.toLowerCase())) return null;
  return value;
}

const grams = (nutrients: unknown, key: string) => {
  const value = amount(nutrients, key, "g");
  return value !== null && value <= 100 ? value : null;
};

function energy(nutrients: unknown) {
  const kj = amount(nutrients, "energy-kj", "kJ") ?? amount(nutrients, "energy", "kJ");
  const kcal = amount(nutrients, "energy-kcal", "kcal") ?? (kj === null ? null : kj / KJ_PER_KCAL);
  return kcal !== null && kcal <= 900 ? kcal : null;
}

/** Ein Teil größer als das Ganze: Welcher Wert falsch ist, lässt sich nicht sagen, also keiner von beiden. */
function plausible(whole: number | null, part: number | null): [number | null, number | null] {
  return whole !== null && part !== null && part > whole ? [null, null] : [whole, part];
}

const empty: Nutrients = { kcal: null, fat: null, saturatedFat: null, carbohydrates: null, sugars: null, fiber: null, protein: null, salt: null };

/** Wandelt das Produkt aus der Antwort von Open Food Facts um. Der Antwort trauen wir nicht: Jeder Wert wird geprüft. */
export function toFood(code: string, product: unknown): Food {
  const set = field(field(product, "nutrition"), "aggregated_set");
  const per = field(set, "per");
  const unit = per === "100g" ? "g" : per === "100ml" ? "ml" : null;
  const basis = `je 100 ${unit ?? "g oder ml"}${unit && field(set, "preparation") === "prepared" ? ", zubereitet" : ""}`;
  const food = { code, name: cleanText(field(product, "product_name")), brand: cleanText(field(product, "brands")), basis };
  // Werte je Portion lassen sich nicht auf 100 g umrechnen, ohne die Portion zu kennen.
  if (per === "serving") return { ...food, nutrients: empty };

  const nutrients = field(set, "nutrients");
  const [fat, saturatedFat] = plausible(grams(nutrients, "fat"), grams(nutrients, "saturated-fat"));
  const [carbohydrates, sugars] = plausible(grams(nutrients, "carbohydrates"), grams(nutrients, "sugars"));
  return {
    ...food,
    nutrients: {
      kcal: energy(nutrients), fat, saturatedFat, carbohydrates, sugars,
      fiber: grams(nutrients, "fiber"), protein: grams(nutrients, "proteins"), salt: grams(nutrients, "salt"),
    },
  };
}
