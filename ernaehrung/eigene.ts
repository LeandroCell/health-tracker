import { isId } from "../tagebuch/eintrag";
import { parseBarcode } from "./barcode";
import { type Food, type Nutrients, cleanText } from "./naehrwerte";

type Key = keyof Nutrients;

/** Was das Formular schickt. Zahlen kommen als getippter Text, damit nur parseFood() sie deutet. */
export type FoodDraft = { id: string; code: string; name: string; brand: string; unit: string } & Record<Key, string>;
export type FoodErrors = Partial<Record<keyof FoodDraft, string>>;

/** Eine Zeile der Tabelle `foods`. Werte je 100 g oder 100 ml, null heißt unbekannt. */
export type FoodRow = {
  id: string; code: string | null; name: string; brand: string | null; unit: "g" | "ml";
  kcal: number | null; fat: number | null; saturated_fat: number | null; carbohydrates: number | null;
  sugars: number | null; fiber: number | null; protein: number | null; salt: number | null;
};

export const MAX_TEXT = 100;

/** Reihenfolge wie auf der Packung. Grenzen und Stellen wie in der Tabelle. */
export const nutrientFields: { key: Key; column: Exclude<keyof FoodRow, "id" | "code" | "name" | "brand" | "unit">; label: string }[] = [
  { key: "kcal", column: "kcal", label: "Energie in kcal" },
  { key: "fat", column: "fat", label: "Fett in g" },
  { key: "saturatedFat", column: "saturated_fat", label: "davon gesättigte Fettsäuren in g" },
  { key: "carbohydrates", column: "carbohydrates", label: "Kohlenhydrate in g" },
  { key: "sugars", column: "sugars", label: "davon Zucker in g" },
  { key: "fiber", column: "fiber", label: "Ballaststoffe in g" },
  { key: "protein", column: "protein", label: "Eiweiß in g" },
  { key: "salt", column: "salt", label: "Salz in g" },
];
const limits = (key: Key) => (key === "kcal" ? { max: 900, digits: 1 } : { max: 100, digits: 2 });
const parts = [["saturatedFat", "fat", "Fett"], ["sugars", "carbohydrates", "Kohlenhydrate"]] as const;

export const emptyDraft = (id: string = crypto.randomUUID()): FoodDraft => ({
  id, code: "", name: "", brand: "", unit: "g", kcal: "", fat: "", saturatedFat: "", carbohydrates: "", sugars: "", fiber: "", protein: "", salt: "",
});

/**
 * Komma oder Punkt trennt die Stellen. Mehr Stellen als die Tabelle speichert, werden gerundet, und zwar am Text:
 * Als Kommazahl gerechnet würde aus 1,005 sonst 1,00. Leer heißt unbekannt, Unlesbares ergibt NaN.
 */
export function toAmount(value: unknown, max: number, digits: number) {
  if (value === undefined || (typeof value === "string" && !value.trim())) return null;
  const match = typeof value === "string" ? /^(\d+)(?:[.,](\d+))?$/.exec(value.trim()) : null;
  if (!match) return NaN;
  const [, whole, fraction = ""] = match;
  const scaled = Number(whole + fraction.slice(0, digits).padEnd(digits, "0")) + ((fraction[digits] ?? "0") >= "5" ? 1 : 0);
  const amount = scaled / 10 ** digits;
  return amount <= max ? amount : NaN;
}

/** Prüft, was der Browser schickt. Jedes falsche Feld bekommt seine eigene Meldung. */
export function parseFood(input: unknown): { row: FoodRow } | { errors: FoodErrors } {
  const draft = (typeof input === "object" && input !== null ? input : {}) as Partial<Record<keyof FoodDraft, unknown>>;
  if (!isId(draft.id)) return { errors: { id: "Lade die Seite neu und versuch es noch einmal." } };
  const errors: FoodErrors = {};

  const name = cleanText(draft.name);
  if (!name) errors.name = "Gib einen Namen ein.";
  else if ([...name].length > MAX_TEXT) errors.name = `Der Name ist zu lang. Möglich sind ${MAX_TEXT} Zeichen.`;
  const brand = cleanText(draft.brand);
  if (brand && [...brand].length > MAX_TEXT) errors.brand = `Die Marke ist zu lang. Möglich sind ${MAX_TEXT} Zeichen.`;

  let code: string | null = null;
  const typed = draft.code ?? "";
  if (typeof typed !== "string" || typed.trim()) {
    const parsed = parseBarcode(typed as string);
    if ("error" in parsed) errors.code = parsed.error;
    else code = parsed.code;
  }

  const unit = draft.unit === "g" || draft.unit === "ml" ? draft.unit : "g";
  if (draft.unit !== unit) errors.unit = "Wähl g oder ml.";

  const values = {} as Nutrients;
  for (const { key } of nutrientFields) {
    const { max, digits } = limits(key);
    values[key] = toAmount(draft[key], max, digits);
    if (Number.isNaN(values[key])) errors[key] = `Gib eine Zahl von 0 bis ${max} ein.`;
  }
  // Fehlt der Teil, gilt 0. Ist ein Wert NaN, ist jeder Vergleich falsch und die Meldung steht schon da.
  for (const [part, whole, wholeName] of parts) {
    if (values[whole] !== null && (values[part] ?? 0) > values[whole]) errors[part] = `Kann nicht mehr sein als ${wholeName}.`;
  }

  if (Object.keys(errors).length) return { errors };
  const row = { id: draft.id, code, name: name!, brand, unit } as FoodRow;
  for (const { key, column } of nutrientFields) row[column] = values[key];
  return { row };
}

const typedNumber = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

/** Zum Ändern: die gespeicherte Zeile so, wie man sie eintippen würde. */
export function toDraft(row: FoodRow): FoodDraft {
  const draft: FoodDraft = { ...emptyDraft(row.id), code: row.code ?? "", name: row.name, brand: row.brand ?? "", unit: row.unit };
  for (const { key, column } of nutrientFields) draft[key] = typedNumber(row[column]);
  return draft;
}

/** Ein eigenes Produkt in der Form, in der auch die Produkte von Open Food Facts erscheinen. */
export function ownFood(row: FoodRow & { code: string }): Food {
  const nutrients = {} as Nutrients;
  for (const { key, column } of nutrientFields) nutrients[key] = row[column];
  return { code: row.code, name: row.name, brand: row.brand, basis: `je 100 ${row.unit}`, nutrients };
}
