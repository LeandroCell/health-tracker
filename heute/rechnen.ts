/** Rechenregeln der Heute-Ansicht: Vergleich mit dem eigenen Schnitt und die Erholung. Tage sind Texte wie „2026-12-22“. */
import type { Level } from "../ui/bausteine";

/** Höchstens einer pro Tag. Die Quelle hat heute/werte.ts schon gewählt. */
export type DayValue = { day: string; value: number };

export const metrics = ["sleep", "pulse", "hrv", "steps"] as const;
export type MetricName = (typeof metrics)[number];
export type Values = Record<MetricName, DayValue[]>;
/** Diese drei bestimmen die Erholung. Schritte stehen nur daneben. */
export const rated = ["sleep", "pulse", "hrv"] as const;

export type Reading = {
  /** Wert am gezeigten Tag, `null` heißt: fehlt. */
  value: number | null;
  /** Die 30 Tage davor, der älteste zuerst. */
  history: (number | null)[];
  /** Eigener Schnitt und ab welchem Abstand ein Wert auffällt. Fehlt, solange es zu wenige Tage sind. */
  usual: { average: number; limit: number } | null;
  /** 1 besser, -1 schlechter, 0 wie sonst. Bei Schritten heißt es nur mehr oder weniger. */
  effect: -1 | 0 | 1;
};

export type Recovery =
  | { state: "rated"; level: Level }
  /** So viele der 14 Tage sind da. */
  | { state: "collecting"; days: number }
  /** Am gezeigten Tag fehlen mindestens zwei der drei Werte. */
  | { state: "tooFew" }
  /** Die neuesten Werte sind älter als von gestern. */
  | { state: "old" };

export type Judged = Record<MetricName, Reading> & { day: string; recovery: Recovery };

const WINDOW = 30;
export const NEEDED = 14;
/** So viele Standardabweichungen weit gilt ein Wert noch als „wie sonst“. */
const SPREAD = 1.25;
/** Darunter ist ein Unterschied nie der Rede wert: Minuten, Schläge, Millisekunden, Schritte. */
const smallest: Record<MetricName, number> = { sleep: 15, pulse: 1, hrv: 3, steps: 500 };
/** Ungewöhnlich ist erst, was so viele Grenzen weit weg liegt. Mit 1,25 von oben sind das zwei Standardabweichungen. */
const FAR = 1.6;
/** Und mindestens so viele der kleinsten Unterschiede: 45 Minuten, 3 Schläge, 9 Millisekunden. */
const FAR_SMALLEST = 3;
/** Beim Ruhepuls ist weniger besser. */
const direction: Record<MetricName, 1 | -1> = { sleep: 1, pulse: -1, hrv: 1, steps: 1 };

export function shiftDay(day: string, days: number): string {
  // In UTC gerechnet, dort gibt es keine Zeitumstellung.
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const countOf = (values: (number | null)[]) => values.filter((value) => value !== null).length;

export function read(name: MetricName, list: DayValue[], day: string): Reading {
  const byDay = new Map(list.map((entry) => [entry.day, entry.value]));
  const value = byDay.get(day) ?? null;
  const history = Array.from({ length: WINDOW }, (_, index) => byDay.get(shiftDay(day, index - WINDOW)) ?? null);
  const known = history.filter((entry) => entry !== null);
  if (known.length < NEEDED) return { value, history, usual: null, effect: 0 };

  const average = known.reduce((sum, entry) => sum + entry, 0) / known.length;
  const deviation = Math.sqrt(known.reduce((sum, entry) => sum + (entry - average) ** 2, 0) / (known.length - 1));
  const limit = Math.max(SPREAD * deviation, smallest[name]);
  const change = value === null ? 0 : value - average;
  return { value, history, usual: { average, limit }, effect: Math.abs(change) < limit ? 0 : change > 0 === direction[name] > 0 ? 1 : -1 };
}

/** Bewertet den neuesten Tag mit Werten. `null`, wenn es noch gar keine gibt. */
export function judge(values: Values, today: string): Judged | null {
  const day = metrics.flatMap((name) => values[name].map((entry) => entry.day)).filter((entry) => entry <= today).sort().at(-1);
  if (!day) return null;
  const readings = Object.fromEntries(metrics.map((name) => [name, read(name, values[name], day)])) as Record<MetricName, Reading>;
  return { ...readings, day, recovery: recover(readings, day < shiftDay(today, -1)) };
}

function recover(readings: Record<MetricName, Reading>, old: boolean): Recovery {
  if (old) return { state: "old" };
  const three = rated.map((name) => readings[name]);
  if (three.filter(({ usual }) => usual).length < 2) {
    // Es zählt, wann der zweite Wert so weit ist. Der gezeigte Tag gehört dazu, denn morgen ist er ein Vergleichstag.
    const days = three.map(({ value, history }) => countOf([...history.slice(1), value])).sort((a, b) => b - a)[1]!;
    return { state: "collecting", days: Math.min(days, NEEDED) };
  }
  const usable = three.filter(({ value, usual }) => value !== null && usual);
  if (usable.length < 2) return { state: "tooFew" };
  const sum = usable.reduce((total, { effect }) => total + effect, 0);
  return { state: "rated", level: sum > 0 ? "good" : sum < 0 ? "low" : "normal" };
}

/** Die Werte weit außerhalb des eigenen Bereichs, egal in welche Richtung. Leer, solange es nicht mindestens zwei sind. */
export function unusual(judged: Judged): MetricName[] {
  if (judged.recovery.state !== "rated") return [];
  const found = rated.filter((name) => {
    const { value, usual } = judged[name];
    return value !== null && usual !== null && Math.abs(value - usual.average) >= Math.max(FAR * usual.limit, FAR_SMALLEST * smallest[name]);
  });
  return found.length < 2 ? [] : found;
}

/** Wie weit die Form an der Stelle dieses Werts nach außen (1) oder innen (-1) reicht. */
export function pullOf(name: MetricName, { value, usual }: Reading): number {
  if (value === null || !usual) return 0;
  return Math.max(-1, Math.min(1, (direction[name] * (value - usual.average)) / usual.limit / 1.6));
}
