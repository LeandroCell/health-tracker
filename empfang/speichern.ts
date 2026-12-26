// Bricht den Build ab, falls diese Datei je in den Browser gelangen würde.
import "server-only";
import type { AskedRow, SavedRow } from "./faellig";
import type { HourValue } from "./messwerte";
import type { DailyMetric, SleepSegment } from "./pruefen";

/** Fehler mit selbst geschriebenem Text. Nur solche Texte dürfen ins Protokoll. */
export class StorageError extends Error {}

/** Person zum Schlüssel, oder null bei unbekanntem oder gesperrtem Schlüssel. */
export function findPerson(keyHash: string) {
  return callDatabase<string | null>("ingest_person", { p_key_hash: keyHash });
}

/** Kennung der Übertragung, oder null, wenn der Schlüssel inzwischen gesperrt ist. */
export function saveIngest(keyHash: string, timeZone: string, metrics: DailyMetric[], segments: SleepSegment[], rejectedCount: number) {
  return callDatabase<string | null>("save_ingest", { p_key_hash: keyHash, p_time_zone: timeZone, p_metrics: metrics, p_sleep_segments: segments, p_rejected_count: rejectedCount });
}

const LIMIT = 60;
const WINDOW = 10 * 60_000;

/**
 * Hat die Person in den letzten zehn Minuten schon so viele Übertragungen gespeichert? Ein Lauf des Kurzbefehls braucht höchstens vier.
 * Gleichzeitige Anfragen können knapp darüber landen. Das ist in Ordnung, die Bremse soll nur eine Schleife stoppen.
 */
export async function isTooFast(person: string, limit = LIMIT) {
  const query = new URLSearchParams({
    select: "id", person_id: `eq.${person}`, received_at: `gte.${new Date(Date.now() - WINDOW).toISOString()}`, limit: String(limit),
  });
  const runs: unknown[] = await request(`sync_runs?${query}`);
  return runs.length >= limit;
}

/** Welche Tageswerte der Uhr seit `from` da sind, ohne die Werte selbst. */
export function readSaved(person: string, from: string): Promise<SavedRow[]> {
  const query = new URLSearchParams({ select: "day,metric,updated_at", person_id: `eq.${person}`, source: "eq.apple", day: `gte.${from}` });
  return request(`daily_metrics?${query}`);
}

/** Wann die gespeicherten Schlafphasen der Uhr seit `from` begonnen haben, ohne die Phasen selbst. */
export async function readPhaseStarts(person: string, from: string) {
  const query = new URLSearchParams({ select: "start_at", person_id: `eq.${person}`, source: "eq.apple", start_at: `gte.${from}` });
  const rows: { start_at: string }[] = await request(`sleep_segments?${query}`);
  return rows.map(({ start_at }) => start_at);
}

/** Wonach der Server die Person gefragt hat, das Neueste zuerst. Mehr Zeilen liefert Supabase nicht auf einmal, sie reichen für Monate. */
export function readAsked(person: string): Promise<AskedRow[]> {
  const query = new URLSearchParams({ select: "metric,day,asked_at,answered_at,misses", person_id: `eq.${person}`, order: "asked_at.desc", limit: "1000" });
  return request(`health_requests?${query}`);
}

/** Vermerkt die Frage. Falsch, wenn der Schlüssel inzwischen gesperrt ist. */
export function saveAsked(keyHash: string, day: string, metrics: string[]) {
  return callDatabase<boolean>("ask_health_values", { p_key_hash: keyHash, p_day: day, p_metrics: metrics });
}

/** Ersetzt einen Tag eines Messwerts. Ohne Stunden merkt sich die Datenbank nur die Antwort. Falsch, wenn der Schlüssel inzwischen gesperrt ist. */
export function saveHours(keyHash: string, timeZone: string, metric: string, day: string, unit: string, hours: HourValue[]) {
  return callDatabase<boolean>("save_health_values", { p_key_hash: keyHash, p_time_zone: timeZone, p_metric: metric, p_day: day, p_unit: unit, p_hours: hours });
}

export const callDatabase = <Result>(name: string, args: object): Promise<Result> =>
  request(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });

async function request(path: string, init?: { method: string; body: string }) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new StorageError("SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt");
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  // Den Text der Antwort nicht weitergeben, er kann gesendete Werte enthalten. Die Angaben hinter „?“ nennen die Person.
  if (!response.ok) throw new StorageError(`Supabase antwortet auf ${path.split("?")[0]} mit ${response.status}`);
  return response.json();
}
