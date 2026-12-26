"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { isId } from "../tagebuch/eintrag";
import { parseBarcode } from "./barcode";
import { getFoodByCode } from "./daten";
import { type FoodErrors, type FoodRow, ownFood, parseFood } from "./eigene";
import type { Answer } from "./naehrwerte";
import { fetchBrands, fetchFood } from "./open-food-facts";

const PAGE = "/eintragen/ernaehrung";
const GONE = "Das Produkt gibt es nicht mehr.";
const TAKEN = "Zu dieser Nummer hast du schon ein eigenes Produkt.";
/** So meldet Postgres eine Kennung oder Nummer, die es schon gibt. */
const DUPLICATE = "23505";

type Result = { error: string } | { errors: FoodErrors } | { done: true };

/**
 * Sucht ein Produkt zum Barcode, zuerst unter den eigenen, dann bei Open Food Facts.
 * Der Wert kommt aus dem Browser, deshalb die zweite Prüfung.
 */
export async function lookUp(input: string): Promise<Answer | { kind: "invalid"; error: string }> {
  await requirePerson();
  const parsed = parseBarcode(input);
  if ("error" in parsed) return { kind: "invalid", error: parsed.error };
  let own;
  try {
    own = await getFoodByCode(parsed.code);
  } catch (error) {
    return { kind: "failed", ...explain("Ernährung", error) };
  }
  if (own) return { kind: "found", source: "own", food: ownFood(own), id: own.id, unit: own.unit };
  const result = await fetchFood(parsed.code);
  return result.kind === "found" ? { ...result, source: "off" } : result;
}

/** Markenprodukte zum Suchwort. Es geht nur im Inhalt der Anfrage an unseren Server, nie in der Adresse. */
export async function searchBrands(input: unknown) {
  await requirePerson();
  return fetchBrands(typeof input === "string" ? input : "");
}

/** Ändert ein eigenes Produkt. Ohne Treffer gibt es die Kennung nicht, oder sie gehört jemand anderem. */
async function update({ id, ...values }: FoodRow): Promise<Result | "missing"> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("foods").update(values).eq("id", id).select("id")));
  if (error?.code === DUPLICATE) return { errors: { code: TAKEN } };
  if (error) return explain("Ernährung", error);
  return data.length ? { done: true } : "missing";
}

/** Die Kennung kommt aus dem Formular und bleibt dort gleich. So legt ein zweites Senden nichts doppelt an. */
export async function createFood(draft: unknown): Promise<Result> {
  try {
    await requirePerson();
    const parsed = parseFood(draft);
    if ("errors" in parsed) return parsed;
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.from("foods").insert(parsed.row)));
    if (error?.code === DUPLICATE) {
      // Gibt es die Kennung schon, kam dieselbe Eingabe ein zweites Mal. Sonst ist es die Nummer.
      const result = await update(parsed.row);
      if (result === "missing") return { errors: { code: TAKEN } };
      if (!("done" in result)) return result;
    } else if (error) return explain("Ernährung", error);
  } catch (error) {
    return explain("Ernährung", error);
  }
  revalidatePath(PAGE);
  redirect(PAGE);
}

export async function changeFood(draft: unknown): Promise<Result> {
  try {
    await requirePerson();
    const parsed = parseFood(draft);
    if ("errors" in parsed) return parsed;
    const result = await update(parsed.row);
    if (result === "missing") return { error: GONE };
    if (!("done" in result)) return result;
  } catch (error) {
    return explain("Ernährung", error);
  }
  revalidatePath(PAGE);
  redirect(PAGE);
}

export async function deleteFood(id: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: GONE };
    const supabase = await getAuthClient();
    // Ist das Produkt schon weg, etwa nach doppeltem Senden, ist das Ziel auch erreicht.
    const { error } = await answerInTime(Promise.resolve(supabase.from("foods").delete().eq("id", id).select("id")));
    if (error) return explain("Ernährung", error);
  } catch (error) {
    return explain("Ernährung", error);
  }
  revalidatePath(PAGE);
  redirect(PAGE);
}
