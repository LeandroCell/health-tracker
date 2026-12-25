import "server-only";
import type { DailyMetric } from "../empfang/pruefen";
import { StorageError } from "../empfang/speichern";
import { TIME_ZONE } from "./rechnen";

/**
 * Schreibt Tageswerte mit dem Schlüssel des Servers, denn angemeldete Personen dürfen Messwerte nur lesen.
 * `personId` muss deshalb immer aus der geprüften Anmeldung kommen. Vorhandene Werte der Apple Watch werden ersetzt.
 */
export async function saveImport(personId: string, values: DailyMetric[]) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new StorageError("SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt");
  const updatedAt = new Date().toISOString();
  const response = await fetch(`${url}/rest/v1/daily_metrics?on_conflict=person_id,day,metric,source`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json", prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(values.map(({ day, metric, value }) => ({ person_id: personId, day, metric, source: "apple", value, time_zone: TIME_ZONE, updated_at: updatedAt }))),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  // Den Text der Antwort nicht weitergeben, er kann Werte enthalten.
  if (!response.ok) throw new StorageError(`Supabase antwortet auf daily_metrics mit ${response.status}`);
}
