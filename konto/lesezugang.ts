import "server-only";
import { createHash } from "node:crypto";
import { callDatabase } from "../empfang/speichern";
import { type StoredValue, choose } from "../heute/werte";
import { isTimeZone } from "../tagebuch/zeit";

const MAX_DAYS = 400;
const DAY = 864e5;

export type Period = { from: string; to: string };
type Timed = { occurredAt: string; timeZone: string };
/** Antwort der Datenbank auf `read_values`. */
type Stored = {
  metrics: StoredValue[]; otherMetrics: StoredValue[]; segments: object[]; weights: object[]; goal: number | null;
  healthValues: object[]; weightDetails: object[]; weightProfile: object | null;
  entries: Timed[]; diaryFields: object[]; foodLog: Timed[]; nutritionGoals: object | null;
  habits: object[]; habitChecks: object[]; foods: object[]; recipes: object[]; shoppingItems: object[]; settings: object;
};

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

/** Der Tag am Ort des Eintrags, leer ab dem Jahr 10000. Kennt der Server die Zeitzone nicht, gilt UTC. */
function dayFinder() {
  // Ein Format zu bauen dauert länger als die ganze übrige Arbeit an einem Eintrag, deshalb nur eins je Zeitzone.
  const formats = new Map<string, Intl.DateTimeFormat>();
  return ({ occurredAt, timeZone }: Timed) => {
    let format = formats.get(timeZone);
    if (!format) formats.set(timeZone, format = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: isTimeZone(timeZone) ? timeZone : "UTC" }));
    const at = new Date(occurredAt);
    return Number.isNaN(+at) ? "" : format.format(at);
  };
}

/** Alle Werte des Zeitraums, „limited“ bei zu vielen Abrufen, oder null bei unbekanntem oder gesperrtem Schlüssel. */
export async function readValues(keyHash: string, { from, to }: Period) {
  const stored = await callDatabase<Stored | { limited: true } | null>("read_values", { p_key_hash: keyHash, p_from: from, p_to: to });
  if (!stored) return null;
  if ("limited" in stored) return "limited";
  const { metrics, otherMetrics, segments, weights, goal, entries, healthValues, weightDetails, weightProfile, diaryFields, habits, habitChecks, foods, foodLog, nutritionGoals, recipes, shoppingItems, settings } = stored;
  const names = [...new Set(metrics.map(({ metric }) => metric))];
  const byDay = (a: StoredValue, b: StoredValue) => a.day.localeCompare(b.day) || a.metric.localeCompare(b.metric);
  const dayOf = dayFinder();
  // Die Datenbank gibt an beiden Rändern einen Tag mehr heraus.
  const inPeriod = (list: Timed[]) => list.map((item) => ({ day: dayOf(item), ...item })).filter(({ day }) => from <= day && day <= to);
  const chosen = new Set(names.flatMap((name) => choose(metrics, name)));
  return {
    schemaVersion: 1, from, to,
    dailyMetrics: [...chosen].sort(byDay), sleepSegments: segments, weightEntries: weights, weightGoal: goal,
    otherDailyMetrics: [...metrics.filter((row) => !chosen.has(row)), ...otherMetrics].sort(byDay),
    healthValues, weightDetails, weightProfile,
    diaryEntries: inPeriod(entries), diaryFields, habits, habitChecks,
    foods, foodLog: inPeriod(foodLog), nutritionGoals, recipes, shoppingItems, settings,
  };
}
