import { withoutOverlap } from "./luecken";
import type { Samples } from "./messungen";

type Convert = (value: number) => number;
const times = (factor: number): Convert => (value) => value * factor;
const same = times(1);

/** Schreibweisen je Einheit. Verglichen wird in Kleinbuchstaben und ohne Leerzeichen, Punkte und Klammern. */
const units = {
  "count/min": { "count/min": same, "counts/min": same, bpm: same, "/min": same, "1/min": same, "schläge/min": same, "schläge/minute": same, "beats/min": same, "atemzüge/min": same, "breaths/min": same, "count/s": times(60) },
  kcal: { kcal: same, kj: times(1 / 4.184), j: times(1 / 4184) },
  min: { min: same, mins: same, minuten: same, minutes: same, s: times(1 / 60), sec: times(1 / 60), sek: times(1 / 60), h: times(60), hr: times(60), std: times(60) },
  km: { km: same, m: times(0.001), mi: times(1.609344), yd: times(0.0009144), ft: times(0.0003048) },
  count: { count: same, counts: same, stockwerke: same, etagen: same, floors: same },
  // Health rechnet mit Anteilen und zeigt Prozent. Unter 1 % Sauerstoff gibt es nicht, also ist die Schreibweise eindeutig.
  "%": { "%": (value) => (value <= 1 ? value * 100 : value) },
  "°C": { "°c": same, c: same, degc: same, "°f": (value) => ((value - 32) * 5) / 9, f: (value) => ((value - 32) * 5) / 9, degf: (value) => ((value - 32) * 5) / 9 },
  "ml/kg/min": { "ml/kg/min": same, "ml/kgmin": same, "ml/minkg": same, "ml/min/kg": same, "mlkg-1min-1": same, "mlmin-1kg-1": same },
} satisfies Record<string, Record<string, Convert>>;
type Unit = keyof typeof units;

function converter(unit: Unit, written: string): Convert | undefined {
  // Nur beim großen C trennt sich die Kilokalorie von der Kalorie.
  if (unit === "kcal" && /^cal$/i.test(written.trim())) return written.trim() === "Cal" ? same : times(0.001);
  const known: Record<string, Convert> = units[unit];
  const name = written.toLowerCase().replace(/[\s.·⋅*()]/g, "");
  return Object.hasOwn(known, name) ? known[name] : undefined;
}

/**
 * Was der Server zusätzlich verlangt, in dieser Reihenfolge. `type` ist der Name im Kurzbefehl (shortcuts/health-werte.mjs).
 * `sum`: Der Wert zählt sich über den Tag zusammen. Dann gilt die Uhr vor dem iPhone. Sonst zählt der Schnitt aller Messungen.
 * `min` und `max` gelten für eine einzelne Messung. Was außerhalb liegt, ist ein Messfehler und zählt nicht.
 */
export type HealthMetric = { metric: string; type: string; unit: Unit; sum: boolean; min: number; max: number };
export const healthMetrics: HealthMetric[] = [
  { metric: "heart_rate", type: "Heart Rate", unit: "count/min", sum: false, min: 20, max: 300 },
  { metric: "active_kcal", type: "Active Calories", unit: "kcal", sum: true, min: 0, max: 10_000 },
  { metric: "exercise_minutes", type: "Exercise Time", unit: "min", sum: true, min: 0, max: 1_440 },
  { metric: "stand_minutes", type: "Stand Time", unit: "min", sum: true, min: 0, max: 1_440 },
  { metric: "distance_km", type: "Walking + Running Distance", unit: "km", sum: true, min: 0, max: 300 },
  { metric: "flights_climbed", type: "Flights Climbed", unit: "count", sum: true, min: 0, max: 1_000 },
  { metric: "oxygen_saturation", type: "Oxygen Saturation", unit: "%", sum: false, min: 50, max: 100 },
  { metric: "respiratory_rate", type: "Respiratory Rate", unit: "count/min", sum: false, min: 3, max: 100 },
  // Eine Messung je Nacht. Sie zählt zu Tag und Stunde des Einschlafens, ab 18 Uhr gehört sie also zur Nacht auf den nächsten Tag.
  { metric: "wrist_temperature", type: "Sleep Wrist Temperature", unit: "°C", sum: false, min: 20, max: 45 },
  { metric: "vo2max", type: "VO2 Max", unit: "ml/kg/min", sum: false, min: 5, max: 100 },
  { metric: "walking_heart_rate", type: "Walking Heart Rate Average", unit: "count/min", sum: false, min: 20, max: 300 },
];

/**
 * „72,5“, „72.5“, „1.234,5“, „1,234.5“, „1 234,5“ und „5,2E-05“, auch mit der Einheit dahinter. Alles andere ist NaN.
 * Ein einzelnes Komma oder ein einzelner Punkt trennt immer die Nachkommastellen, Tausender schreibt iOS hier nicht.
 */
function toNumber(written: string, unit: string) {
  const text = (unit && written.endsWith(unit) ? written.slice(0, -unit.length) : written).trim().replace(/(?<=\d)\s(?=\d{3}(\D|$))/g, "");
  const decimal = Math.max(text.lastIndexOf(","), text.lastIndexOf("."));
  const plain = decimal < 0 ? text : `${text.slice(0, decimal).replaceAll(text[decimal] === "," ? "." : ",", "")}.${text.slice(decimal + 1)}`;
  return /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(plain) ? Number(plain) : NaN;
}

export type HourValue = { hour: number; samples: number; total: number; minimum: number; maximum: number };

/**
 * Rechnet die Messungen eines Tages je Stunde zusammen. Maßgeblich ist, wann eine Messung am Ort begann.
 * Bei unbekannten Einheiten oder unlesbaren Zahlen fehlt etwas. Dann darf das Ergebnis keinen gespeicherten Tag ersetzen.
 */
export function hoursOf({ unit, sum, min, max }: HealthMetric, { day, timeZone, samples }: Samples): { hours: HourValue[]; unknownUnits: string[]; unreadable: number } {
  const clock = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const unknown = new Set<string>();
  const seen = new Set<string>();
  let unreadable = 0;
  const usable = samples.flatMap((sample) => {
    const [start, end] = [Date.parse(sample.start), Date.parse(sample.end)];
    const [date, hour] = clock.format(start).split(" ");
    const key = `${start} ${end} ${sample.value} ${sample.source}`;
    if (date !== day || end < start || seen.has(key)) return [];
    seen.add(key);
    const convert = converter(unit, sample.unit);
    if (!convert) unknown.add(sample.unit);
    const number = toNumber(sample.value, sample.unit);
    if (Number.isNaN(number)) unreadable++;
    const value = convert ? convert(number) : NaN;
    // Eine Summe von 0 sagt nichts aus, „nicht gemessen“ sieht genauso aus.
    return value >= min && value <= max && value > 0 ? [{ start, end, hour: Number(hour), value, watch: /watch/i.test(sample.source) }] : [];
  }).sort((a, b) => a.start - b.start);

  const hours = new Map<number, HourValue>();
  for (const { hour, value } of sum ? withoutOverlap(usable, ({ watch }) => watch) : usable) {
    const before = hours.get(hour);
    hours.set(hour, before
      ? { hour, samples: before.samples + 1, total: before.total + value, minimum: Math.min(before.minimum, value), maximum: Math.max(before.maximum, value) }
      : { hour, samples: 1, total: value, minimum: value, maximum: value });
  }
  return { hours: [...hours.values()].sort((a, b) => a.hour - b.hour), unknownUnits: [...unknown], unreadable };
}
