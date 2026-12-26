import "server-only";
import { cache } from "react";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { DayValue, Values } from "./rechnen";

/** Eine Zeile aus `daily_metrics`. */
export type StoredValue = { day: string; metric: string; source: string; value: number };

const METRICS = ["sleep_minutes", "resting_hr", "hrv_sdnn", "hrv_garmin", "steps"];
/** 31 Tage mit fünf Messwerten aus höchstens drei Quellen. */
const ENOUGH = 31 * METRICS.length * 3;

/**
 * Die einzige Stelle, die zwischen zwei Quellen wählt (contracts/README.md): von Hand vor der Uhr.
 * Zwischen zwei Uhren gibt es keine Regel, dann gilt immer dieselbe, damit die Anzeige nicht springt.
 */
export function choose(rows: StoredValue[], metric: string): StoredValue[] {
  const rank = ["manual", "apple", "garmin"];
  const best = new Map<string, StoredValue>();
  for (const row of rows) {
    const other = best.get(row.day);
    if (row.metric === metric && (!other || rank.indexOf(row.source) < rank.indexOf(other.source))) best.set(row.day, row);
  }
  return [...best.values()];
}

/** Dieselbe Auswahl ohne die Quelle, für die Anzeige. */
export const pick = (rows: StoredValue[], metric: string): DayValue[] => choose(rows, metric).map(({ day, value }) => ({ day, value }));

export function valuesFrom(rows: StoredValue[]): Values {
  const latest = (list: DayValue[]) => list.reduce((last, { day }) => (day > last ? day : last), "");
  const [apple, garmin] = [pick(rows, "hrv_sdnn"), pick(rows, "hrv_garmin")];
  return {
    sleep: pick(rows, "sleep_minutes"),
    pulse: pick(rows, "resting_hr"),
    // Die beiden HRV-Werte sind unterschiedlich gemessen und lassen sich nicht vergleichen.
    hrv: latest(garmin) > latest(apple) ? garmin : apple,
    steps: pick(rows, "steps"),
  };
}

/** Die neuesten Werte der angemeldeten Person. Welche Zeilen das sind, entscheidet die Datenbank anhand der Anmeldung. Je Aufruf der Seite nur einmal. */
export const getValues = cache(async (): Promise<Values> => {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(
    supabase.from("daily_metrics").select("day, metric, source, value").in("metric", METRICS).order("day", { ascending: false }).limit(ENOUGH),
  ));
  if (error) throw new Error(`Werte nicht lesbar: ${error.code}`);
  return valuesFrom(data);
});
