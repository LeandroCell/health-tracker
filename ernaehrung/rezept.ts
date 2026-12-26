import { isId } from "../tagebuch/eintrag";
import { MAX_TEXT, toAmount } from "./eigene";
import { type Nutrients, cleanText } from "./naehrwerte";
import { type DayTotal, type Shares, macroShares, parseAmount, portion, sumDay } from "./protokoll";

// Grenzen wie in der Tabelle und in save_recipe.
export const MAX_ITEMS = 40;
export const MAX_PORTIONS = 50;
/** So viele Einträge hat die Einkaufsliste einer Person höchstens. */
export const MAX_SHOPPING = 300;
const MAX_AMOUNT = 5000;
const RELOAD = "Lade die Seite neu und versuch es noch einmal.";
const PORTIONS = `Gib eine ganze Zahl von 1 bis ${MAX_PORTIONS} ein.`;

/** Eine Zutat mit der Menge für alle Portionen des Rezepts. Name und Nährwerte sind eine Kopie, null heißt unbekannt. */
export type Ingredient = { id: string; name: string; amount: number; unit: "g" | "ml"; nutrients: Nutrients };
export type Recipe = { id: string; name: string; portions: number; ingredients: Ingredient[] };

/** Was das Formular je Zutat schickt. Ohne Produkt bleibt die gespeicherte Zutat mit dieser Kennung. Zahlen als getippter Text. */
export type ItemDraft = { id: string; food?: string; amount: string };
export type RecipeDraft = { id: string; name: string; portions: string; items: ItemDraft[] };
export type RecipeErrors = Partial<Record<"id" | "name" | "portions" | "items" | `food${number}` | `amount${number}`, string>>;
type Item = { id: string; food?: string; amount: number };

/** Prüft, was der Browser schickt. Jedes falsche Feld bekommt seine eigene Meldung. */
export function parseRecipe(input: unknown): { recipe: { id: string; name: string; portions: number; items: Item[] } } | { errors: RecipeErrors } {
  const draft = (typeof input === "object" && input !== null ? input : {}) as Partial<Record<keyof RecipeDraft, unknown>>;
  if (!isId(draft.id)) return { errors: { id: RELOAD } };
  const errors: RecipeErrors = {};

  const name = cleanText(draft.name);
  if (!name) errors.name = "Gib einen Namen ein.";
  else if ([...name].length > MAX_TEXT) errors.name = `Der Name ist zu lang. Möglich sind ${MAX_TEXT} Zeichen.`;

  const typed = typeof draft.portions === "string" ? draft.portions.trim() : "";
  const portions = Number(typed);
  if (!/^\d+$/.test(typed) || portions < 1 || portions > MAX_PORTIONS) errors.portions = PORTIONS;

  const list = Array.isArray(draft.items) ? draft.items : [];
  if (list.length === 0) errors.items = "Füg mindestens eine Zutat hinzu.";
  if (list.length > MAX_ITEMS) errors.items = `Möglich sind höchstens ${MAX_ITEMS} Zutaten.`;
  const items: Item[] = [];
  if (!errors.items) {
    list.forEach((value, index) => {
      const item = (typeof value === "object" && value !== null ? value : {}) as Partial<Record<keyof ItemDraft, unknown>>;
      const amount = parseAmount(item.amount);
      if ("error" in amount) errors[`amount${index}`] = amount.error;
      if (item.food !== undefined && !isId(item.food)) errors[`food${index}`] = "Wähl ein Produkt.";
      else if (!("error" in amount) && isId(item.id)) items.push({ id: item.id, ...(item.food && { food: item.food }), amount: amount.amount });
    });
    // Die Kennungen vergibt das Formular, daran kann niemand etwas ausbessern.
    const ids = list.map((item) => (item as Partial<ItemDraft> | null)?.id);
    if (!ids.every(isId) || new Set(ids).size < ids.length) return { errors: { id: RELOAD } };
  }

  if (Object.keys(errors).length) return { errors };
  return { recipe: { id: draft.id, name: name!, portions, items } };
}

/** Gegessene Portionen, 0,1 bis 50. Mehr Stellen nach dem Komma lassen sich auf einem Teller nicht abmessen. */
export function parsePortions(input: unknown): { portions: number } | { error: string } {
  const text = typeof input === "string" ? input.trim() : "";
  const portions = /^\d+(?:[.,]\d)?$/.test(text) ? toAmount(text, MAX_PORTIONS, 1) : NaN;
  return portions && portions >= 0.1 ? { portions } : { error: `Gib 0,1 bis ${MAX_PORTIONS} Portionen ein, mit höchstens einer Stelle nach dem Komma.` };
}

/** Menge einer Zutat für `eaten` Portionen, auf 0,1 gerundet und nie 0. In ganzen Zehnteln gerechnet, damit nichts falsch rundet. */
export function scale(amount: number, portions: number, eaten: number) {
  const tenths = Math.round((Math.round(amount * 10) * Math.round(eaten * 10)) / (portions * 10));
  return Math.max(tenths, 1) / 10;
}

/** Jede Zutat auf die gegessenen Portionen gerechnet. Kommt eine über 5000, wie im Tagesprotokoll erlaubt, gilt keine. */
export function scaleRecipe({ portions, ingredients }: Recipe, eaten: number): Ingredient[] | { error: string } {
  const scaled = ingredients.map((item) => ({ ...item, amount: scale(item.amount, portions, eaten) }));
  return scaled.some(({ amount }) => amount > MAX_AMOUNT) ? { error: `So viele Portionen gehen nicht: Eine Zutat käme über ${MAX_AMOUNT} g oder ml.` } : scaled;
}

/** Was auf die Einkaufsliste soll. */
export function parseShoppingName(input: unknown): { name: string } | { error: string } {
  const name = cleanText(input);
  if (!name) return { error: "Gib ein, was fehlt." };
  return [...name].length > MAX_TEXT ? { error: `Das ist zu lang. Möglich sind ${MAX_TEXT} Zeichen.` } : { name };
}

/** „320 kcal“. Fehlen Angaben, ist die Zahl nur eine Untergrenze. Fehlen alle, gibt es keine. */
export function kcalText({ value, missing }: DayTotal, suffix = "") {
  if (value === null) return "kcal: keine Angabe";
  return `${missing ? "mindestens " : ""}${value.toLocaleString("de-DE", { maximumFractionDigits: 0 })} kcal${suffix}`;
}

export const countText = (count: number) => `${count} ${count === 1 ? "Zutat" : "Zutaten"}`;

/** Summen über alle Zutaten, mit der Menge, die jeweils dasteht. g und ml werden dabei nie zusammengezählt, nur ihre Nährwerte. */
export const totalsOf = (items: { amount: number; nutrients: Nutrients }[]) => sumDay(items.map(({ nutrients, amount }) => portion(nutrients, amount)));

export function recipeShares(items: { amount: number; nutrients: Nutrients }[]) {
  const totals = totalsOf(items);
  // Fehlt etwas bei einer Zutat, wäre die Summe nur eine Untergrenze und die Aufteilung falsch.
  const known = (key: keyof Shares) => (totals[key].missing ? null : totals[key].value);
  return macroShares({ protein: known("protein"), fat: known("fat"), carbohydrates: known("carbohydrates") });
}

/** Etwa „2 Zutaten, 320 kcal je Portion“. */
export function recipeDetail({ portions, ingredients }: Recipe) {
  const { kcal } = totalsOf(ingredients);
  return `${countText(ingredients.length)}, ${kcalText({ ...kcal, value: kcal.value === null ? null : kcal.value / portions }, " je Portion")}`;
}

export type RecipeGroup<T> = { recipeLog: string; name: string; entries: T[] };

/** Zeilen, die zusammen als ein Rezept eingetragen wurden, stehen an der Stelle der ersten beisammen. Alle übrigen bleiben einzeln. */
export function byRecipe<T extends { recipe: string | null; recipeLog: string | null }>(entries: T[]): (T | RecipeGroup<T>)[] {
  const result: (T | RecipeGroup<T>)[] = [];
  const groups = new Map<string, RecipeGroup<T>>();
  for (const entry of entries) {
    if (!entry.recipeLog) {
      result.push(entry);
      continue;
    }
    let group = groups.get(entry.recipeLog);
    if (!group) {
      group = { recipeLog: entry.recipeLog, name: entry.recipe ?? "", entries: [] };
      groups.set(entry.recipeLog, group);
      result.push(group);
    }
    group.entries.push(entry);
  }
  return result;
}
