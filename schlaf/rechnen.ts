/** Rechenregeln für den Schlaf. Eine Nacht gehört zum Tag des Aufwachens. */
import { type DayValue, NEEDED, type Reading, read, shiftDay } from "../heute/rechnen";

export type Night = { day: string; value: number | null; /** Wie voll der Mond ist, von 0 bis 1. */ share: number };
export type CalendarNight = Night & { /** `ahead`: noch nicht da, oder vor der ersten Nacht. */ state: "night" | "missing" | "ahead" };

export type Sleep = {
  night: Night & { value: number };
  /** Dieselbe Bewertung wie auf „Heute“. */
  reading: Reading;
  /** Womit der Mond vergleicht: mit dem eigenen Schnitt, vor 14 Nächten mit der längsten. */
  compared: "usual" | "longest";
  /** Bei so vielen Minuten ist der Mond voll. */
  full: number;
  /** So viele Nächte der letzten 31 sind da. */
  known: number;
  /** Fünf Wochen, jede beginnt am Montag. */
  calendar: CalendarNight[];
  /** Die letzten sieben Nächte gegen den Schnitt der 30 davor. */
  balance: { changes: { day: string; change: number | null }[]; total: number; nights: number; average: number } | null;
  /** In diesem Bereich liegt die mittlere Hälfte der letzten 30 Nächte. */
  spread: { low: number; high: number; values: number[] } | null;
};

const WEEKS = 5;

/** Fasst alles zusammen, was die Seite zeigt. `null`, wenn es noch keine Nacht gibt. */
export function summarize(list: DayValue[], today: string): Sleep | null {
  const nights = list.filter(({ day }) => day <= today).sort((a, b) => (a.day < b.day ? -1 : 1));
  const latest = nights.at(-1);
  if (!latest) return null;
  const { day, value } = latest;
  const byDay = new Map(nights.map((night) => [night.day, night.value]));

  const reading = read("sleep", nights, day);
  const recent = [...reading.history, value].filter((entry) => entry !== null);
  const full = reading.usual?.average ?? Math.max(...recent);
  const shareOf = (minutes: number) => Math.min(1, minutes / full);

  // Der Montag kommt in UTC heraus, dort gibt es keine Zeitumstellung.
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  const start = shiftDay(day, -weekday - 7 * (WEEKS - 1));
  const calendar = Array.from({ length: 7 * WEEKS }, (_, index): CalendarNight => {
    const at = shiftDay(start, index);
    const minutes = byDay.get(at) ?? null;
    if (minutes !== null) return { day: at, value: minutes, share: shareOf(minutes), state: "night" };
    return { day: at, value: null, share: 0, state: at > day || at < nights[0]!.day ? "ahead" : "missing" };
  });

  return {
    night: { day, value, share: shareOf(value) },
    reading,
    compared: reading.usual ? "usual" : "longest",
    full,
    known: recent.length,
    calendar,
    balance: balanceOf(nights, byDay, day),
    spread: spreadOf([...reading.history.slice(1), value].filter((entry) => entry !== null)),
  };
}

function balanceOf(nights: DayValue[], byDay: Map<string, number>, day: string): Sleep["balance"] {
  const first = shiftDay(day, -6);
  const average = read("sleep", nights, first).usual?.average;
  if (average === undefined) return null;
  const changes = Array.from({ length: 7 }, (_, index) => {
    const at = shiftDay(first, index);
    const minutes = byDay.get(at);
    return { day: at, change: minutes === undefined ? null : minutes - average };
  });
  const known = changes.flatMap(({ change }) => change ?? []);
  return { changes, total: known.reduce((sum, change) => sum + change, 0), nights: known.length, average };
}

function spreadOf(values: number[]): Sleep["spread"] {
  if (values.length < NEEDED) return null;
  const [low, high] = middleHalf(values);
  return { low, high, values };
}

/** Zwischen diesen beiden Werten liegt die mittlere Hälfte. */
export function middleHalf(values: number[]): [low: number, high: number] {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (part: number) => {
    const place = part * (sorted.length - 1);
    const below = Math.floor(place);
    return sorted[below]! + (place - below) * ((sorted[below + 1] ?? sorted[below]!) - sorted[below]!);
  };
  return [at(0.25), at(0.75)];
}
