/** Rechenregeln für Herz und Körper. Der Vergleich mit dem eigenen Schnitt kommt aus heute/rechnen.ts. */
import { type DayValue, NEEDED, type Reading, read, shiftDay } from "../heute/rechnen";

export type Shown = Reading & { day: string };
export type HrvKind = "apple" | "garmin";

const newest = (list: DayValue[]) => list.reduce((last, { day }) => (day > last ? day : last), "");

/** Der neueste Tag bis heute mit seinem Vergleich. `null` ohne Werte. */
export function latest(name: "pulse" | "hrv", list: DayValue[], today: string): Shown | null {
  const day = newest(list.filter((entry) => entry.day <= today));
  return day ? { day, ...read(name, list, day) } : null;
}

/** Kleinster und größter ganzer Wert, der noch „wie sonst“ heißt. Dieselbe Grenze wie in read(), dort liegt sie selbst schon außerhalb. */
export const usualRange = ({ average, limit }: NonNullable<Reading["usual"]>) => [Math.floor(average - limit) + 1, Math.ceil(average + limit) - 1] as const;

/** So viele Tage fehlen noch bis zum eigenen Schnitt. Es zählen die 30 Tage vor dem nächsten möglichen Wert, der gezeigte gehört dazu. */
export function missingDays({ day, value, history }: Shown, today: string): number {
  const first = shiftDay(today > day ? today : shiftDay(day, 1), -history.length);
  const known = [...history, value].filter((entry, index) => entry !== null && shiftDay(day, index - history.length) >= first).length;
  return Math.max(0, NEEDED - known);
}

/** Zeitpunkte der Schläge in Sekunden, der erste bei null. */
export function beats(perMinute: number, seconds: number): number[] {
  // Erst multiplizieren, dann teilen: So landet ein Schlag genau auf dem Ende und fällt sicher weg.
  const count = Math.ceil((seconds * perMinute) / 60) + 1;
  return Array.from({ length: count }, (_, index) => (index * 60) / perMinute).filter((at) => at < seconds);
}

/** Die beiden HRV-Werte sind unterschiedlich gemessen. Es gilt die Messart mit dem neuesten Tag, bei Gleichstand Apple, wie auf Heute. */
export function newerHrv(allApple: DayValue[], allGarmin: DayValue[], today: string): { kind: HrvKind; days: DayValue[] } {
  const [apple, garmin] = [allApple, allGarmin].map((list) => list.filter(({ day }) => day <= today)) as [DayValue[], DayValue[]];
  return newest(garmin) > newest(apple) ? { kind: "garmin", days: garmin } : { kind: "apple", days: apple };
}

/** Ein Diagramm je Messart im Zeitraum. Der Name steht immer dabei, sonst vergleicht man beim Blättern Unvergleichbares. */
export function hrvCharts(apple: DayValue[], garmin: DayValue[]): { title: string; days: DayValue[] }[] {
  const charts = [{ title: "HRV, Apple", days: apple }, { title: "HRV, Garmin", days: garmin }].filter(({ days }) => days.length);
  return charts.length ? charts : [{ title: "HRV", days: [] }];
}
