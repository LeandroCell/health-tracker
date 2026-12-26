"use server";

import { createHash } from "node:crypto";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { isId } from "../tagebuch/eintrag";
import { isTimeZone } from "../tagebuch/zeit";
import { nutrientFields } from "./eigene";
import type { Nutrients } from "./naehrwerte";
import { when } from "./protokoll-daten";
import { type Ingredient, MAX_SHOPPING, type RecipeErrors, parsePortions, parseRecipe, parseShoppingName, scaleRecipe } from "./rezept";
import { getRecipe } from "./rezept-daten";

const PAGE = "/eintragen/ernaehrung";
const RELOAD = "Lade die Seite neu und versuch es noch einmal.";
const NO_RECIPE = "Das Rezept gibt es nicht mehr.";
const NOT_LISTED = "Das steht nicht mehr auf der Liste.";
/** So meldet Postgres eine Kennung, die es schon gibt. */
const DUPLICATE = "23505";
/** So meldet save_recipe ein fehlendes Produkt oder eine fehlende Zutat. */
const MISSING = "P0002";

type Result = { error: string } | { done: true };

/**
 * Kennung der Zeile an `position`, abgeleitet aus der Kennung des Versuchs. Ein zweites Senden ergibt dieselben Kennungen.
 * Die Stelle steht am Ende: Nach Kennung sortiert bleiben die Zutaten in der Reihenfolge des Rezepts.
 */
function rowId(id: string, position: number) {
  const hex = createHash("sha256").update(id).digest("hex").slice(0, 30) + position.toString(16).padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function columns(nutrients: Nutrients) {
  const row: Record<string, number | null> = {};
  for (const { key, column } of nutrientFields) row[column] = nutrients[key];
  return row;
}

/** Alle Zeilen in einem Schritt, es gibt nie nur einen Teil. Gibt es die erste schon als eigene, kam derselbe Versuch ein zweites Mal an. */
async function insertAll(table: "food_log" | "shopping_items", rows: { id: string }[]): Promise<Result> {
  const supabase = await getAuthClient();
  const { error } = await answerInTime(Promise.resolve(supabase.from(table).insert(rows)));
  if (error?.code === DUPLICATE) {
    // Eigene Zeilen findet die Abfrage, fremde nicht.
    const own = await answerInTime(Promise.resolve(supabase.from(table).select("id").eq("id", rows[0]!.id)));
    if (own.error) return explain("Rezepte", own.error);
    if (own.data.length === 0) return { error: RELOAD };
  } else if (error) return explain("Rezepte", error);
  refresh();
  return { done: true };
}

/** Das Rezept auf die Portionen gerechnet. Ohne Zutaten gilt es als gelöscht. */
async function scaled(recipeId: unknown, portions: unknown): Promise<{ name: string; items: Ingredient[] } | { error: string }> {
  const eaten = parsePortions(portions);
  if ("error" in eaten) return eaten;
  const recipe = isId(recipeId) ? await getRecipe(recipeId) : undefined;
  if (!recipe?.ingredients.length) return { error: NO_RECIPE };
  const items = scaleRecipe(recipe, eaten.portions);
  return "error" in items ? items : { name: recipe.name, items };
}

/** Anlegen und ändern. Name und Nährwerte jeder Zutat liest die Datenbank selbst aus dem eigenen Produkt oder der bisherigen Zutat. */
export async function saveRecipe(draft: unknown): Promise<{ error: string } | { errors: RecipeErrors }> {
  try {
    await requirePerson();
    const parsed = parseRecipe(draft);
    if ("errors" in parsed) return parsed;
    const { id, name, portions, items } = parsed.recipe;
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.rpc("save_recipe", { p_id: id, p_name: name, p_portions: portions, p_items: items })));
    if (error?.code === MISSING) return { error: `Ein Produkt oder eine Zutat gibt es nicht mehr. ${RELOAD}` };
    if (error) return explain("Rezepte", error);
  } catch (error) {
    return explain("Rezepte", error);
  }
  revalidatePath(PAGE);
  redirect(PAGE);
}

export async function deleteRecipe(id: unknown): Promise<{ error: string }> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: NO_RECIPE };
    const supabase = await getAuthClient();
    // Ist das Rezept schon weg, etwa nach doppeltem Senden, ist das Ziel auch erreicht. Die Zutaten löscht die Datenbank mit.
    const { error } = await answerInTime(Promise.resolve(supabase.from("recipes").delete().eq("id", id).select("id")));
    if (error) return explain("Rezepte", error);
  } catch (error) {
    return explain("Rezepte", error);
  }
  revalidatePath(PAGE);
  redirect(PAGE);
}

/**
 * Jede Zutat wird eine eigene Zeile im Tagesprotokoll: g und ml lassen sich nicht zusammenzählen, ohne die Dichte zu schätzen.
 * `id` kommt aus dem Browser und bleibt bis zum Erfolg gleich. Daraus entstehen die Kennungen der Zeilen und die gemeinsame `recipe_log`.
 */
export async function logRecipe(id: unknown, recipeId: unknown, portions: unknown, timeZone: unknown, day?: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id) || !isTimeZone(timeZone)) return { error: RELOAD };
    const occurred_at = when(day, timeZone);
    if (typeof occurred_at !== "string") return occurred_at;
    const recipe = await scaled(recipeId, portions);
    if ("error" in recipe) return recipe;
    return await insertAll("food_log", recipe.items.map(({ name, amount, unit, nutrients }, position) => ({
      id: rowId(id, position), occurred_at, time_zone: timeZone, name, amount, unit, recipe: recipe.name, recipe_log: id, ...columns(nutrients),
    })));
  } catch (error) {
    return explain("Ernährung", error);
  }
}

/** Löscht alle Zeilen, die zusammen als ein Rezept eingetragen wurden. Sind sie schon weg, ist das Ziel auch erreicht. */
export async function deleteRecipeLog(recipeLogId: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(recipeLogId)) return { error: "Den Eintrag gibt es nicht mehr." };
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.from("food_log").delete().eq("recipe_log", recipeLogId).select("id")));
    if (error) return explain("Ernährung", error);
  } catch (error) {
    return explain("Ernährung", error);
  }
  refresh();
  return { done: true };
}

/** Höchstens 300 Einträge je Person. Stehen alle Zeilen schon da, kam derselbe Versuch ein zweites Mal an. */
async function addToList(rows: ({ id: string; name: string } & Partial<Pick<Ingredient, "amount" | "unit">>)[]): Promise<Result> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("shopping_items").select("id")));
  if (error) return explain("Einkaufsliste", error);
  const listed = new Set(data.map(({ id }) => id));
  if (rows.every(({ id }) => listed.has(id))) {
    refresh();
    return { done: true };
  }
  if (listed.size + rows.length > MAX_SHOPPING) return { error: `Auf der Einkaufsliste ist kein Platz mehr. Möglich sind ${MAX_SHOPPING} Einträge.` };
  return insertAll("shopping_items", rows);
}

export async function addShopping(id: unknown, name: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: RELOAD };
    const parsed = parseShoppingName(name);
    if ("error" in parsed) return parsed;
    return await addToList([{ id, name: parsed.name }]);
  } catch (error) {
    return explain("Einkaufsliste", error);
  }
}

/** Je Zutat eine Zeile mit der Menge für die Portionen. Kennungen wie beim Eintragen. */
export async function shopRecipe(id: unknown, recipeId: unknown, portions: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: RELOAD };
    const recipe = await scaled(recipeId, portions);
    if ("error" in recipe) return recipe;
    return await addToList(recipe.items.map(({ name, amount, unit }, position) => ({ id: rowId(id, position), name, amount, unit })));
  } catch (error) {
    return explain("Einkaufsliste", error);
  }
}

/** Ohne Treffer steht der Eintrag nicht mehr da, oder er gehört jemand anderem. */
export async function setShoppingDone(id: unknown, done: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: NOT_LISTED };
    if (typeof done !== "boolean") return { error: RELOAD };
    const supabase = await getAuthClient();
    const { data, error } = await answerInTime(Promise.resolve(supabase.from("shopping_items").update({ done }).eq("id", id).select("id")));
    if (error) return explain("Einkaufsliste", error);
    if (data.length === 0) return { error: NOT_LISTED };
  } catch (error) {
    return explain("Einkaufsliste", error);
  }
  refresh();
  return { done: true };
}

export async function clearDone(): Promise<Result> {
  try {
    await requirePerson();
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.from("shopping_items").delete().eq("done", true).select("id")));
    if (error) return explain("Einkaufsliste", error);
  } catch (error) {
    return explain("Einkaufsliste", error);
  }
  refresh();
  return { done: true };
}
