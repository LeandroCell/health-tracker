import { localTime, toInstant } from "./zeit";

const HOUR = 60 * 60 * 1000;
/** Stunden, bis die Hälfte abgebaut ist: im Mittel, und die Spanne bei gesunden Erwachsenen. Quelle: „EFSA erklärt Koffein“, 2015, siehe docs/decisions.md. */
export const HALF_LIFE = { short: 2, usual: 4, long: 8 };
/** So weit zurück zählen Einträge. Danach ist selbst bei 8 Stunden Halbwertszeit weniger als ein Fünfzigstel übrig. */
export const LOOK_BACK = 48 * HOUR;

export type Drink = { at: number; mg: number };
type Range = { low: number; usual: number; high: number };
export type Course = { start: number; end: number; /** Der Moment der Schätzung und was da noch übrig ist. */ at: number; now: number; atEnd: Range; points: (Range & { at: number })[] };

/** Was von allen Getränken bis `at` noch da ist. Vereinfacht: Jedes wirkt sofort ganz und wird dann gleichmäßig abgebaut. */
export const left = (drinks: Drink[], at: number, halfLife: number) =>
  drinks.reduce((sum, drink) => (drink.at <= at ? sum + drink.mg * 0.5 ** ((at - drink.at) / HOUR / halfLife) : sum), 0);

/** Auf 5 mg gerundet: Genauer ist die Schätzung nicht. */
export const roundMg = (mg: number) => Math.round(mg / 5) * 5;
export const aboutMg = (mg: number) => (mg < 5 ? "unter 5 mg" : `etwa ${roundMg(mg).toLocaleString("de-DE")} mg`);

/** Wann es am Ort das nächste Mal so spät ist. `minutes` zählt ab Mitternacht. */
export function nextTime(minutes: number, now: number, timeZone: string): number {
  const today = Date.parse(`${localTime(new Date(now), timeZone).slice(0, 10)}T00:00Z`);
  const on = (day: number) => toInstant(new Date(today + day * 24 * HOUR + minutes * 60_000).toISOString().slice(0, 16), timeZone)!.getTime();
  return on(0) > now ? on(0) : on(1);
}

/** Verlauf bis zur Schlafenszeit (Minuten ab Mitternacht) oder, wenn sie nicht bekannt ist, bis Mitternacht. Null, wenn fast nichts mehr da ist. */
export function courseOf(drinks: Drink[], now: number, timeZone: string, bedtime: number | null): Course | null {
  if (left(drinks, now, HALF_LIFE.long) < 5) return null;
  const range = (at: number, counted = drinks): Range => ({
    low: left(counted, at, HALF_LIFE.short), usual: left(counted, at, HALF_LIFE.usual), high: left(counted, at, HALF_LIFE.long),
  });
  const end = nextTime(bedtime ?? 0, now, timeZone);
  const start = Math.min(end - 18 * HOUR, now - 6 * HOUR);
  const points = [];
  for (let at = start; at < end; at += HOUR / 4) points.push({ at, ...range(at) });
  points.push({ at: end, ...range(end) });
  // Auch genau jetzt ein Punkt, dort beginnt der gestrichelte Teil.
  if (!points.some(({ at }) => at === now)) points.splice(points.findIndex(({ at }) => at > now), 0, { at: now, ...range(now) });
  for (const at of new Set(drinks.map((drink) => drink.at).filter((at) => at > start && at < end))) {
    // Zwei Punkte zur selben Zeit, davor und danach, ergeben den senkrechten Sprung.
    const same = points.findIndex((point) => point.at >= at);
    const before = { at, ...range(at, drinks.filter((drink) => drink.at !== at)) };
    points.splice(same, points[same]!.at === at ? 1 : 0, before, { at, ...range(at) });
  }
  return { start, end, at: now, now: left(drinks, now, HALF_LIFE.usual), atEnd: range(end), points };
}
