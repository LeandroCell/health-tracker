import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { FoodRow } from "./eigene";

const COLUMNS = "id, code, name, brand, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt";

/** Welche Zeilen das sind, entscheidet überall hier die Datenbank anhand der Anmeldung. Fehler nennen nie die Nummer. */
async function select(id?: string): Promise<FoodRow[]> {
  const supabase = await getAuthClient();
  const query = supabase.from("foods").select(COLUMNS);
  const { data, error } = await answerInTime(Promise.resolve(id ? query.eq("id", id) : query.order("name").order("id")));
  if (error) throw new Error(`Eigene Produkte nicht lesbar: ${error.code}`);
  return data;
}

/** Eigene Produkte nach Name. Die Kennung entscheidet bei gleichem Namen, so bleibt die Reihenfolge fest. */
export const getFoods = () => select();

export const getFood = async (id: string) => (await select(id))[0];

/**
 * `code` muss schon mit parseBarcode geprüft sein. Zu einer Nummer gibt es höchstens ein eigenes Produkt.
 * Verglichen wird hier und nicht in der Datenbank: Als Filter stünde die Nummer in der Adresse und damit in den Protokollen von Supabase.
 */
export const getFoodByCode = async (code: string) => (await select()).find((food): food is FoodRow & { code: string } => food.code === code);
