import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import openapi from "../contracts/openapi.json";

export type Metric = "steps" | "resting_hr" | "hrv_sdnn" | "sleep_minutes" | "weight";
export type DailyMetric = { day: string; metric: Metric; value: number };
type IngestRequest = { timeZone: string; dailyMetrics: DailyMetric[]; sleepSegments?: unknown[] };
export type Rejection = { list: "dailyMetrics"; index: number; code: "OUT_OF_RANGE" | "FUTURE_DATE" };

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
  if (body.sleepSegments) return { error: "„/sleepSegments“ wird erst ab Aufgabe 1.5 angenommen." };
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
