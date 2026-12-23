/** Erfundene Werte für Vorschau und Tests. Sie gehören zu keiner echten Person und sind bei jedem Aufruf gleich. */
import type { DayValue, HourValue } from "./werte";

/** Ein Sonntag: Die Woche davor hat dadurch genau einen Wert, alles davor gar keinen. */
export const INVENTED_FROM = "2024-06-02";

const metrics = { steps: [2500, 14500, 0], sleep_minutes: [330, 510, 0], resting_hr: [51, 62, 0], weight: [79.2, 81.4, 1] } as const;

/** Immer dieselbe „Zufallszahl“ von 0 bis unter 1 für denselben Text. */
function noise(text: string): number {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32;
}

/** Etwa jeder achte Tag fehlt, als wäre die Uhr nicht getragen worden. */
export function inventedDays(metric: keyof typeof metrics, today: string): DayValue[] {
  const [low, high, digits] = metrics[metric];
  const days: DayValue[] = [];
  for (const date = new Date(`${INVENTED_FROM}T00:00:00Z`); date.toISOString().slice(0, 10) <= today; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.toISOString().slice(0, 10);
    if (day !== INVENTED_FROM && noise(`${metric} fehlt ${day}`) < 0.12) continue;
    days.push({ day, value: Number((low + noise(`${metric} ${day}`) * (high - low)).toFixed(digits)) });
  }
  return days;
}

/** Puls je Stunde, großzügig um den Tag herum. Welche Stunden dazugehören, entscheidet das Diagramm. */
export function inventedHours(day: string, now: Date): HourValue[] {
  if (day < INVENTED_FROM) return [];
  const midnight = Date.parse(`${day}T00:00:00Z`);
  return Array.from({ length: 52 }, (_, index) => new Date(midnight + (index - 14) * 3_600_000))
    .filter((start) => start <= now && noise(`puls fehlt ${start.toISOString()}`) >= 0.12)
    .map((start) => {
      const random = noise(`puls ${start.toISOString()}`);
      const value = (start.getUTCHours() < 6 ? 52 : 68) + Math.round(random * 14);
      return { start: start.toISOString(), value, min: value - 4 - Math.round(random * 5), max: value + 6 + Math.round(random * 30) };
    });
}
