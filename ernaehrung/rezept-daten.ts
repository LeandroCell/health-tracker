import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { type FoodRow, nutrientFields } from "./eigene";
import type { Nutrients } from "./naehrwerte";
import type { Ingredient, Recipe } from "./rezept";

const RECIPES = "id, name, portions";
const ITEMS = "recipe_id, id, position, name, amount, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt";
const SHOPPING = "id, name, amount, unit, done";
/** Mehr Zeilen liefert Supabase nicht auf einmal. 40 Zutaten bei 26 Rezepten wären schon mehr. */
const PAGE = 1000;

/** Ein Eintrag der Einkaufsliste. Menge und Einheit gibt es nur zusammen. */
export type ShoppingItem = { id: string; name: string; amount: number | null; unit: "g" | "ml" | null; done: boolean };

type ItemRow = Omit<FoodRow, "code" | "brand"> & { recipe_id: string; position: number; amount: number };

async function allItems(id?: string): Promise<ItemRow[]> {
  const supabase = await getAuthClient();
  const rows: ItemRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const query = supabase.from("recipe_items").select(ITEMS);
    const { data, error } = await answerInTime(Promise.resolve((id ? query.eq("recipe_id", id) : query).order("recipe_id").order("position").order("id").range(from, from + PAGE - 1)));
    if (error) throw new Error(`Zutaten nicht lesbar: ${error.code}`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Welche Zeilen das sind, entscheidet die Datenbank anhand der Anmeldung. Rezepte nach Name, bei gleichem Namen nach Kennung. */
async function select(id?: string): Promise<Recipe[]> {
  const supabase = await getAuthClient();
  const query = supabase.from("recipes").select(RECIPES);
  const [recipes, items] = await Promise.all([answerInTime(Promise.resolve(id ? query.eq("id", id) : query.order("name").order("id"))), allItems(id)]);
  if (recipes.error) throw new Error(`Rezepte nicht lesbar: ${recipes.error.code}`);
  return recipes.data.map(({ id, name, portions }) => ({
    id, name, portions,
    ingredients: items.filter((item) => item.recipe_id === id).map((item): Ingredient => {
      const nutrients = {} as Nutrients;
      for (const { key, column } of nutrientFields) nutrients[key] = item[column];
      return { id: item.id, name: item.name, amount: item.amount, unit: item.unit, nutrients };
    }),
  }));
}

export const getRecipes = () => select();

export const getRecipe = async (id: string): Promise<Recipe | undefined> => (await select(id))[0];

/** Die eigene Einkaufsliste in der Reihenfolge des Anlegens. Zutaten eines Rezepts entstehen gleichzeitig, sie stehen nach Name. */
export async function getShopping(): Promise<ShoppingItem[]> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("shopping_items").select(SHOPPING).order("created_at").order("name").order("id")));
  if (error) throw new Error(`Einkaufsliste nicht lesbar: ${error.code}`);
  return data;
}
