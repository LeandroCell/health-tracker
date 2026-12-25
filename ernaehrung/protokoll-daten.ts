import "server-only";
import { shiftDay } from "../heute/rechnen";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { nutrientFields } from "./eigene";
import type { Nutrients } from "./naehrwerte";
import type { Goals } from "./protokoll";

/** Ein Eintrag im Tagesprotokoll. Nährwerte je 100 von `unit`, null heißt unbekannt. */
export type LogEntry = { id: string; occurredAt: string; timeZone: string; name: string; amount: number; unit: "g" | "ml"; water: boolean; nutrients: Nutrients };

const COLUMNS = "id, occurred_at, time_zone, name, amount, unit, water, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt";
const GOALS = "kcal, protein, fat, carbohydrates, water";

/** Ein Tag wie „2026-01-15“, den es im Kalender gibt. */
export const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value)) && shiftDay(value, 0) === value;

/**
 * Einträge vom Vortag bis zum Folgetag von `day`, ältere zuerst. Welcher Tag gilt, entscheidet erst der Browser mit onDay():
 * Er kennt die Zeitzone, und jeder Eintrag zählt zum Tag an seinem Ort, bis zu 14 Stunden neben UTC.
 */
export async function getLog(day: string): Promise<LogEntry[]> {
  const supabase = await getAuthClient();
  const query = supabase.from("food_log").select(COLUMNS)
    .gte("occurred_at", `${shiftDay(day, -2)}T00:00:00Z`).lte("occurred_at", `${shiftDay(day, 3)}T00:00:00Z`)
    .order("occurred_at").order("created_at").order("id");
  const { data, error } = await answerInTime(Promise.resolve(query));
  if (error) throw new Error(`Tagesprotokoll nicht lesbar: ${error.code}`);
  return data.map((row) => {
    const nutrients = {} as Nutrients;
    for (const { key, column } of nutrientFields) nutrients[key] = row[column];
    return { id: row.id, occurredAt: row.occurred_at, timeZone: row.time_zone, name: row.name, amount: row.amount, unit: row.unit, water: row.water, nutrients };
  });
}

/** Ohne gespeicherte Zeile gibt es kein Ziel. */
export async function getGoals(): Promise<Goals> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("nutrition_goals").select(GOALS)));
  if (error) throw new Error(`Ziele nicht lesbar: ${error.code}`);
  return data[0] ?? { kcal: null, protein: null, fat: null, carbohydrates: null, water: null };
}
