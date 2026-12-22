// Bricht den Build ab, falls diese Datei je in den Browser gelangen würde.
import "server-only";
import type { DailyMetric } from "./pruefen";

/** Fehler mit selbst geschriebenem Text. Nur solche Texte dürfen ins Protokoll. */
export class StorageError extends Error {}

/** Person zum Schlüssel, oder null bei unbekanntem oder gesperrtem Schlüssel. */
export function findPerson(keyHash: string) {
  return callDatabase("ingest_person", { p_key_hash: keyHash });
}

/** Kennung der Übertragung, oder null, wenn der Schlüssel inzwischen gesperrt ist. */
export function saveIngest(keyHash: string, timeZone: string, metrics: DailyMetric[], rejectedCount: number) {
  return callDatabase("save_ingest", { p_key_hash: keyHash, p_time_zone: timeZone, p_metrics: metrics, p_rejected_count: rejectedCount });
}

async function callDatabase(name: string, args: object): Promise<string | null> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new StorageError("SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  // Den Text der Antwort nicht weitergeben, er kann gesendete Werte enthalten.
  if (!response.ok) throw new StorageError(`Supabase antwortet auf ${name} mit ${response.status}`);
  return response.json();
}
