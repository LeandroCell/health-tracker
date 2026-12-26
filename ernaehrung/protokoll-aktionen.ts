"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { localDay } from "../diagramme/zeitraum";
import { explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { isId } from "../tagebuch/eintrag";
import { isTimeZone, toInstant } from "../tagebuch/zeit";
import { getFood } from "./daten";
import { type GoalKey, parseAmount, parseGoals } from "./protokoll";
import { isDay } from "./protokoll-daten";

const PAGE = "/eintragen/ernaehrung";
const RELOAD = "Lade die Seite neu und versuch es noch einmal.";
const GONE = "Den Eintrag gibt es nicht mehr.";
/** So meldet Postgres eine Kennung oder Zeile, die es schon gibt. */
const DUPLICATE = "23505";

type Result = { error: string } | { done: true };

/** Für heute gilt jetzt. Für frühere Tage 12 Uhr am Ort der Person: So bleibt der Eintrag auch bei einer Zeitumstellung am richtigen Tag. */
function when(day: unknown, timeZone: string): string | { error: string } {
  const now = new Date();
  const today = localDay(now, timeZone);
  if (day === undefined || day === today) return now.toISOString();
  if (!isDay(day) || day < "2000-01-02") return { error: RELOAD };
  if (day > today) return { error: "Dieser Tag hat noch nicht begonnen." };
  return toInstant(`${day}T12:00`, timeZone)!.toISOString();
}

/** Die Kennung kommt aus dem Browser und bleibt bis zum Erfolg gleich. So legt ein zweites Senden nichts doppelt an. */
async function insert(row: { id: string } & Record<string, unknown>): Promise<Result> {
  const supabase = await getAuthClient();
  const { error } = await answerInTime(Promise.resolve(supabase.from("food_log").insert(row)));
  if (error?.code === DUPLICATE) {
    // Eigene Einträge findet die Abfrage, fremde nicht.
    const own = await answerInTime(Promise.resolve(supabase.from("food_log").select("id").eq("id", row.id)));
    if (own.error) return explain("Ernährung", own.error);
    if (own.data.length === 0) return { error: RELOAD };
  } else if (error) return explain("Ernährung", error);
  refresh();
  return { done: true };
}

/** Name, Einheit und Nährwerte liest der Server aus dem eigenen Produkt. Der Browser nennt nur, welches und wie viel. */
export async function logFood(id: unknown, foodId: unknown, amount: unknown, timeZone: unknown, day?: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id) || !isTimeZone(timeZone)) return { error: RELOAD };
    const parsed = parseAmount(amount);
    if ("error" in parsed) return parsed;
    const occurred_at = when(day, timeZone);
    if (typeof occurred_at !== "string") return occurred_at;
    const food = isId(foodId) ? await getFood(foodId) : undefined;
    if (!food) return { error: "Das Produkt gibt es nicht mehr." };
    const { name, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt } = food;
    return await insert({ id, occurred_at, time_zone: timeZone, amount: parsed.amount, name, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt });
  } catch (error) {
    return explain("Ernährung", error);
  }
}

export async function logWater(id: unknown, amount: unknown, timeZone: unknown, day?: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id) || !isTimeZone(timeZone)) return { error: RELOAD };
    const parsed = parseAmount(amount);
    if ("error" in parsed) return parsed;
    const occurred_at = when(day, timeZone);
    if (typeof occurred_at !== "string") return occurred_at;
    return await insert({ id, occurred_at, time_zone: timeZone, amount: parsed.amount, name: "Wasser", unit: "ml", water: true });
  } catch (error) {
    return explain("Ernährung", error);
  }
}

/** Ohne Treffer gibt es den Eintrag nicht mehr, oder er gehört jemand anderem. */
export async function changeAmount(id: unknown, amount: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: GONE };
    const parsed = parseAmount(amount);
    if ("error" in parsed) return parsed;
    const supabase = await getAuthClient();
    const { data, error } = await answerInTime(Promise.resolve(supabase.from("food_log").update({ amount: parsed.amount }).eq("id", id).select("id")));
    if (error) return explain("Ernährung", error);
    if (data.length === 0) return { error: GONE };
  } catch (error) {
    return explain("Ernährung", error);
  }
  refresh();
  return { done: true };
}

export async function deleteLog(id: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: GONE };
    const supabase = await getAuthClient();
    // Ist der Eintrag schon weg, etwa nach doppeltem Senden, ist das Ziel auch erreicht.
    const { error } = await answerInTime(Promise.resolve(supabase.from("food_log").delete().eq("id", id).select("id")));
    if (error) return explain("Ernährung", error);
  } catch (error) {
    return explain("Ernährung", error);
  }
  refresh();
  return { done: true };
}

/** Eine Zeile je Person: ändern, und gibt es noch keine, anlegen. */
export async function saveGoals(draft: unknown): Promise<{ error: string } | { errors: Partial<Record<GoalKey, string>> }> {
  try {
    const { id: person } = await requirePerson();
    const parsed = parseGoals(draft);
    if ("errors" in parsed) return parsed;
    const supabase = await getAuthClient();
    const change = () => answerInTime(Promise.resolve(supabase.from("nutrition_goals").update(parsed.goals).eq("person_id", person).select("person_id")));
    const changed = await change();
    if (changed.error) return explain("Ernährung", changed.error);
    if (changed.data.length === 0) {
      let { error } = await answerInTime(Promise.resolve(supabase.from("nutrition_goals").insert(parsed.goals)));
      // Ein anderes Gerät war gerade schneller.
      if (error?.code === DUPLICATE) ({ error } = await change());
      if (error) return explain("Ernährung", error);
    }
  } catch (error) {
    return explain("Ernährung", error);
  }
  revalidatePath(PAGE);
  redirect(PAGE);
}
