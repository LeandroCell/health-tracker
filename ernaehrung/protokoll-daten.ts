import "server-only";
import { localDay } from "../diagramme/zeitraum";
import { shiftDay } from "../heute/rechnen";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { toInstant } from "../tagebuch/zeit";
import { nutrientFields } from "./eigene";
import type { Nutrients } from "./naehrwerte";
import type { Goals } from "./protokoll";
import { isDayPart, toInstantOf } from "./suchen";

/**
 * Ein Eintrag im Tagesprotokoll. Nährwerte je 100 von `unit`, null heißt unbekannt.
 * Zeilen mit derselben `recipeLog` wurden zusammen als Rezept `recipe` eingetragen, sonst sind beide null.
 */
export type LogEntry = {
  id: string; occurredAt: string; timeZone: string; name: string; amount: number; unit: "g" | "ml"; water: boolean; nutrients: Nutrients;
  recipe: string | null; recipeLog: string | null;
};

const COLUMNS = "id, occurred_at, time_zone, name, amount, unit, water, recipe, recipe_log, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt";
const GOALS = "kcal, protein, fat, carbohydrates, water";

// Die Spalten stehen in COLUMNS als Text, deshalb kennt TypeScript ihre Typen hier nicht.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toEntry(row: any): LogEntry {
  const nutrients = {} as Nutrients;
  for (const { key, column } of nutrientFields) nutrients[key] = row[column];
  return {
    id: row.id, occurredAt: row.occurred_at, timeZone: row.time_zone, name: row.name, amount: row.amount, unit: row.unit, water: row.water, nutrients,
    recipe: row.recipe, recipeLog: row.recipe_log,
  };
}

/** Ein Tag wie „2026-01-15“, den es im Kalender gibt. */
export const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value)) && shiftDay(value, 0) === value;

/** Mit Tageszeit gilt deren Uhrzeit, siehe toInstantOf(). Ohne: Für heute gilt jetzt. Für frühere Tage 12 Uhr am Ort der Person: So bleibt der Eintrag auch bei einer Zeitumstellung am richtigen Tag. */
export function when(day: unknown, timeZone: string, part?: unknown): string | { error: string } {
  const now = new Date();
  const today = localDay(now, timeZone);
  if (part !== undefined && !isDayPart(part)) return { error: "Lade die Seite neu und versuch es noch einmal." };
  if (day === undefined || day === today) return part ? toInstantOf(part, today, timeZone, now) : now.toISOString();
  if (!isDay(day) || day < "2000-01-02") return { error: "Lade die Seite neu und versuch es noch einmal." };
  if (day > today) return { error: "Dieser Tag hat noch nicht begonnen." };
  return part ? toInstantOf(part, day, timeZone, now) : toInstant(`${day}T12:00`, timeZone)!.toISOString();
}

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
  return data.map(toEntry);
}

/** Ein eigener Eintrag, um ihn noch einmal einzutragen. Fremde findet die Abfrage nicht. */
export async function getLogged(id: string): Promise<LogEntry | undefined> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("food_log").select(COLUMNS).eq("id", id).eq("water", false)));
  if (error) throw new Error(`Eintrag nicht lesbar: ${error.code}`);
  return data[0] && toEntry(data[0]);
}

/** Zuletzt Gegessenes, jedes Lebensmittel nur einmal und mit der letzten Menge. Ohne die Zutaten von Rezepten: Ein einziges Gericht füllte sonst die ganze Liste. */
export async function getRecent(): Promise<LogEntry[]> {
  const supabase = await getAuthClient();
  const query = supabase.from("food_log").select(COLUMNS).eq("water", false).order("occurred_at", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  const { data, error } = await answerInTime(Promise.resolve(query));
  if (error) throw new Error(`Tagesprotokoll nicht lesbar: ${error.code}`);
  const latest = new Map<string, LogEntry>();
  for (const entry of data.map(toEntry)) {
    if (entry.recipeLog) continue;
    const key = `${entry.unit} ${entry.name}`;
    if (!latest.has(key)) latest.set(key, entry);
  }
  return [...latest.values()].slice(0, 8);
}

/** Ohne gespeicherte Zeile gibt es kein Ziel. */
export async function getGoals(): Promise<Goals> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("nutrition_goals").select(GOALS)));
  if (error) throw new Error(`Ziele nicht lesbar: ${error.code}`);
  return data[0] ?? { kcal: null, protein: null, fat: null, carbohydrates: null, water: null };
}
