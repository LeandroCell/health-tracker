import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import openapi from "../contracts/openapi.json";
import { shiftDay } from "../heute/rechnen";

export type Metric = "steps" | "resting_hr" | "hrv_sdnn" | "sleep_minutes" | "weight";
export type DailyMetric = { day: string; metric: Metric; value: number };
export type SleepSegment = { start: string; end: string; phase: "awake" | "core" | "deep" | "rem" | "unspecified" };
export type IngestRequest = { timeZone: string; dailyMetrics: DailyMetric[]; sleepSegments?: SleepSegment[] };
export type Rejection = { list: "dailyMetrics" | "sleepSegments"; index: number; code: "OUT_OF_RANGE" | "FUTURE_DATE" | "END_BEFORE_START" | "NIGHT_INCOMPLETE" };

/** Erlaubte Werte, wie in contracts/README.md. */
const LIMITS: Record<Metric, [min: number, max: number]> = {
  steps: [1, 200_000],
  resting_hr: [20, 200],
  hrv_sdnn: [1, 500],
  sleep_minutes: [1, 1_440],
  weight: [20, 400],
};

const isIngestRequest = addFormats(new Ajv2020({ strict: false }))
  .addSchema(openapi, "vertrag")
  .compile<IngestRequest>({ $ref: "vertrag#/components/schemas/IngestRequest" });

/** Prüft die Form gegen den Vertrag. Der Fehlertext nennt nur die Stelle, nie den Wert. */
export function parseIngest(body: unknown): { data: IngestRequest } | { error: string } {
  if (!isIngestRequest(body)) {
    return { error: `Falsche Form an Stelle „${isIngestRequest.errors?.[0]?.instancePath || "/"}“.` };
  }
  if (!isTimeZone(body.timeZone)) return { error: "Falsche Form an Stelle „/timeZone“." };
  // Das Jahr 0 besteht die Formprüfung, die Datenbank kennt es aber nicht.
  const yearZero = body.dailyMetrics.findIndex(({ day }) => day.startsWith("0000"));
  if (yearZero >= 0) return { error: `Falsche Form an Stelle „/dailyMetrics/${yearZero}/day“.` };
  // Jahre vor 1000 und Schaltsekunden bestehen die Formprüfung ebenfalls, JavaScript rechnet damit nicht richtig.
  const isBroken = (time: string) => time.startsWith("0") || Number.isNaN(Date.parse(time));
  const broken = body.sleepSegments?.findIndex(({ start, end }) => isBroken(start) || isBroken(end)) ?? -1;
  if (broken >= 0) return { error: `Falsche Form an Stelle „/sleepSegments/${broken}“.` };
  return { data: body };
}

/** Trennt mögliche von unmöglichen Werten. */
export function splitMetrics({ timeZone, dailyMetrics }: IngestRequest, now: Date) {
  // Schwedisch schreibt ein Datum als JJJJ-MM-TT, das lässt sich als Text vergleichen.
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(now);
  const accepted: DailyMetric[] = [];
  const rejected: Rejection[] = [];
  dailyMetrics.forEach((item, index) => {
    const [min, max] = LIMITS[item.metric];
    if (item.value < min || item.value > max) rejected.push({ list: "dailyMetrics", index, code: "OUT_OF_RANGE" });
    else if (item.day > today) rejected.push({ list: "dailyMetrics", index, code: "FUTURE_DATE" });
    else accepted.push(item);
  });
  return { accepted, rejected };
}

const LONGEST = 24 * 60 * 60_000;
/** So viel darf die Uhr des iPhones vorgehen. */
const TOLERANCE = 5 * 60_000;

/** Tag des Aufwachens zu jeder Phase. Dieselbe Grenze wie in save_ingest: Ab 18 Uhr am Ort zählt eine Phase zum nächsten Tag. */
export function nightsOf(segments: Pick<SleepSegment, "start">[], timeZone: string) {
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  return segments.map(({ start }) => {
    const [day, hour] = local.format(new Date(start)).split(" ") as [string, string];
    return Number(hour) < 18 ? day : shiftDay(day, 1);
  });
}

/**
 * Trennt mögliche von unmöglichen Schlafphasen. Die Datenbank ersetzt jede gesendete Nacht ganz.
 * Ist eine Phase unmöglich, fällt deshalb ihre ganze Nacht weg, und die gespeicherte bleibt vollständig.
 */
export function splitSegments({ timeZone, sleepSegments = [] }: IngestRequest, now: Date) {
  const codes = sleepSegments.map(({ start, end }): Rejection["code"] | undefined => {
    const length = Date.parse(end) - Date.parse(start);
    if (length <= 0) return "END_BEFORE_START";
    if (length > LONGEST) return "OUT_OF_RANGE";
    if (Date.parse(end) > +now + TOLERANCE) return "FUTURE_DATE";
  });
  const nights = nightsOf(sleepSegments, timeZone);
  const incomplete = new Set(nights.filter((_, index) => codes[index]));

  const accepted: SleepSegment[] = [];
  const rejected: Rejection[] = [];
  sleepSegments.forEach((segment, index) => {
    if (incomplete.has(nights[index]!)) rejected.push({ list: "sleepSegments", index, code: codes[index] ?? "NIGHT_INCOMPLETE" });
    else accepted.push(segment);
  });
  return { accepted, rejected };
}

export function isTimeZone(name: string) {
  // Intl nimmt auch Abstände wie „+01:00“ an. Die kennen keine Zeitumstellung.
  if (!/^[A-Za-z]/.test(name)) return false;
  try {
    new Intl.DateTimeFormat("sv-SE", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}
