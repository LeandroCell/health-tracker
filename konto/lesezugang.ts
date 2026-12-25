import "server-only";
import { createHash } from "node:crypto";
import { callDatabase } from "../empfang/speichern";
import { type StoredValue, choose } from "../heute/werte";

const MAX_DAYS = 400;
const DAY = 864e5;

export type Period = { from: string; to: string };
/** Antwort der Datenbank auf `read_values`. */
type Stored = { metrics: StoredValue[]; segments: object[]; weights: object[]; goal: number | null };

/** Prüfsumme zum Leseschlüssel im Kopf der Anfrage, oder null. Der Schlüssel für den Kurzbefehl beginnt mit „ht_“ und gilt hier nicht. */
export function readKeyHash(request: Request) {
  const key = request.headers.get("authorization")?.match(/^Bearer (hr_[\w-]{43})$/i)?.[1];
  return key ? createHash("sha256").update(key).digest("hex") : null;
}

/** Beide Tage zählen mit. Unbekannte Angaben werden abgelehnt, auch eine für die Person. Der Fehlertext nennt nie einen Wert. */
export function parsePeriod(params: URLSearchParams): Period | { error: string } {
  if ([...params.keys()].some((name) => name !== "from" && name !== "to")) return { error: "Erlaubt sind nur „from“ und „to“." };
  const [from, ...moreFrom] = params.getAll("from");
  const [to, ...moreTo] = params.getAll("to");
  if (!isDay(from) || moreFrom.length) return { error: "Falsche Form an Stelle „from“. Erwartet wird ein Tag wie 2026-01-15." };
  if (!isDay(to) || moreTo.length) return { error: "Falsche Form an Stelle „to“. Erwartet wird ein Tag wie 2026-01-15." };
  if (from > to) return { error: "„from“ liegt nach „to“." };
  if ((Date.parse(to) - Date.parse(from)) / DAY >= MAX_DAYS) return { error: `Höchstens ${MAX_DAYS} Tage auf einmal.` };
  return { from, to };
}

function isDay(text: string | undefined): text is string {
  // Das Jahr 0 kennt die Datenbank nicht. Den 30. Februar würde JavaScript still in den März verschieben.
  if (!text || !/^\d{4}-\d\d-\d\d$/.test(text) || text.startsWith("0000")) return false;
  const day = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(+day) && day.toISOString().slice(0, 10) === text;
}

/** Alle Werte des Zeitraums, „limited“ bei zu vielen Abrufen, oder null bei unbekanntem oder gesperrtem Schlüssel. */
export async function readValues(keyHash: string, { from, to }: Period) {
  const stored = await callDatabase<Stored | { limited: true } | null>("read_values", { p_key_hash: keyHash, p_from: from, p_to: to });
  if (!stored) return null;
  if ("limited" in stored) return "limited";
  const { metrics, segments, weights, goal } = stored;
  const names = [...new Set(metrics.map(({ metric }) => metric))];
  const byDay = (a: StoredValue, b: StoredValue) => a.day.localeCompare(b.day) || a.metric.localeCompare(b.metric);
  return { schemaVersion: 1, from, to, dailyMetrics: names.flatMap((name) => choose(metrics, name)).sort(byDay), sleepSegments: segments, weightEntries: weights, weightGoal: goal };
}
