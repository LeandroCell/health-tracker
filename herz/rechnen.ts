/** Rechenregeln für Herz und Körper. Der Vergleich mit dem eigenen Schnitt kommt aus heute/rechnen.ts. */
import { type DayValue, type Reading, read } from "../heute/rechnen";

export type Shown = Reading & { day: string };
export type HrvKind = "apple" | "garmin";

const newest = (list: DayValue[]) => list.reduce((last, { day }) => (day > last ? day : last), "");

/** Der neueste Tag bis heute mit seinem Vergleich. `null` ohne Werte. */
export function latest(name: "pulse" | "hrv", list: DayValue[], today: string): Shown | null {
  const day = newest(list.filter((entry) => entry.day <= today));
  return day ? { day, ...read(name, list, day) } : null;
}

/** Zeitpunkte der Schläge in Sekunden, der erste bei null. */
export function beats(perMinute: number, seconds: number): number[] {
  // Erst multiplizieren, dann teilen: So landet ein Schlag genau auf dem Ende und fällt sicher weg.
  const count = Math.ceil((seconds * perMinute) / 60) + 1;
  return Array.from({ length: count }, (_, index) => (index * 60) / perMinute).filter((at) => at < seconds);
}

/** Die beiden HRV-Werte sind unterschiedlich gemessen. Es gilt die Messart mit dem neuesten Tag, bei Gleichstand Apple, wie auf Heute. */
export function newerHrv(apple: DayValue[], garmin: DayValue[]): { kind: HrvKind; days: DayValue[] } {
  return newest(garmin) > newest(apple) ? { kind: "garmin", days: garmin } : { kind: "apple", days: apple };
}

/** Diagramme für den Verlauf: zwei, wenn der Zeitraum beide Messarten hat, sonst eines. */
export function hrvCharts(apple: DayValue[], garmin: DayValue[]): { title: string; days: DayValue[] }[] {
  if (apple.length && garmin.length) return [{ title: "HRV, Apple", days: apple }, { title: "HRV, Garmin", days: garmin }];
  return [{ title: "HRV", days: apple.length ? apple : garmin }];
}
