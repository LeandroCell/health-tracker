import "server-only";
import { type DailyMetric, type SleepSegment, nightsOf } from "../empfang/pruefen";
import { StorageError } from "../empfang/speichern";
import { TIME_ZONE } from "./rechnen";

/**
 * Schreibt Tageswerte mit dem Schlüssel des Servers, denn angemeldete Personen dürfen Messwerte nur lesen.
 * `personId` muss deshalb immer aus der geprüften Anmeldung kommen. Vorhandene Werte der Apple Watch werden ersetzt.
 */
export async function saveImport(personId: string, values: DailyMetric[]) {
  const updatedAt = new Date().toISOString();
  await request("daily_metrics?on_conflict=person_id,day,metric,source", "resolution=merge-duplicates,return=minimal",
    values.map(({ day, metric, value }) => ({ person_id: personId, day, metric, source: "apple", value, time_zone: TIME_ZONE, updated_at: updatedAt })));
}

/** Supabase gibt höchstens 1000 Zeilen auf einmal heraus. */
const PAGE = 1_000;
const PAGES = 5;

/**
 * Ergänzt fehlende Nächte. Hat eine schon Phasen, bleibt sie, wie sie ist: Das iPhone hat sie geschickt, oder ein früherer Import.
 * Zurück kommt, wie viele Nächte das betrifft. Alles steht in einer Anweisung. Bricht sie ab, fehlt das ganze Paket und nie ein Teil einer Nacht.
 */
export async function saveNights(personId: string, segments: SleepSegment[]) {
  const starts = segments.map(({ start }) => start).sort();
  // Ein Tag Abstand, denn eine gespeicherte Nacht kann früher begonnen haben als die aus der Datei.
  const edge = (time: string, days: number) => new Date(Date.parse(time) + days * 86_400_000).toISOString();
  const query = new URLSearchParams([
    ["select", "start_at"], ["person_id", `eq.${personId}`], ["start_at", `gte.${edge(starts[0]!, -1)}`], ["start_at", `lte.${edge(starts.at(-1)!, 1)}`], ["order", "start_at"], ["limit", String(PAGE)],
  ]);
  const rows: { start_at: string }[] = [];
  let from: number;
  do {
    from = rows.length;
    rows.push(...(await Promise.all(Array.from({ length: PAGES }, (_, index) => request(`sleep_segments?${query}&offset=${from + index * PAGE}`)))).flat());
  } while (rows.length - from === PAGE * PAGES);
  const saved = new Set(nightsOf(rows.map(({ start_at }) => ({ start: start_at })), TIME_ZONE));
  const nights = nightsOf(segments, TIME_ZONE);
  const missing = segments.filter((_, index) => !saved.has(nights[index]!));
  if (missing.length) await request("sleep_segments?on_conflict=person_id,start_at,phase", "resolution=ignore-duplicates,return=minimal",
    missing.map(({ start, end, phase }) => ({ person_id: personId, start_at: start, end_at: end, phase, source: "apple", time_zone: TIME_ZONE })));
  return new Set(nights.filter((night) => saved.has(night))).size;
}

/** Mit `rows` wird geschrieben, ohne wird gelesen. */
async function request(path: string, prefer?: string, rows?: object[]): Promise<{ start_at: string }[]> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new StorageError("SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt");
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: rows ? "POST" : "GET",
    headers: { apikey: key, "content-type": "application/json", ...(prefer && { prefer }) },
    ...(rows && { body: JSON.stringify(rows) }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  // Den Text der Antwort nicht weitergeben, er kann Werte enthalten. Die Angaben hinter „?“ nennen die Person.
  if (!response.ok) throw new StorageError(`Supabase antwortet auf ${path.split("?")[0]} mit ${response.status}`);
  return rows ? [] : response.json();
}
