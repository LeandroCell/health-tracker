import { localTime } from "../tagebuch/zeit";
import { toAmount } from "./eigene";
import type { Nutrients } from "./naehrwerte";

type Key = keyof Nutrients;
const KEYS: Key[] = ["kcal", "fat", "saturatedFat", "carbohydrates", "sugars", "fiber", "protein", "salt"];

/** Gegessene oder getrunkene Menge in g oder ml, so wie sie getippt wurde. */
export function parseAmount(input: unknown): { amount: number } | { error: string } {
  const amount = toAmount(input, 5000, 1);
  return amount !== null && amount > 0 ? { amount } : { error: "Gib eine Menge von 0,1 bis 5000 ein." };
}

/** Nährwerte je 100 auf die Menge umgerechnet. Gerundet wird erst bei der Anzeige. */
export function portion(nutrients: Nutrients, amount: number): Nutrients {
  const result = { ...nutrients };
  for (const key of KEYS) {
    const value = nutrients[key];
    result[key] = value === null ? null : (value * amount) / 100;
  }
  return result;
}

export type DayTotal = { value: number | null; missing: number };

// Kommazahlen addiert ergeben 0,1 + 0,2 = 0,30000000000000004, und das Ergebnis hängt von der Reihenfolge ab.
// Ganze Millionstel lassen sich exakt und in jeder Reihenfolge gleich addieren.
const SCALE = 1e6;

/** Summe je Nährwert. `missing` zählt die Einträge ohne Angabe, damit die Summe nicht vollständiger wirkt, als sie ist. */
export function sumDay(portions: Nutrients[]): Record<Key, DayTotal> {
  const totals = {} as Record<Key, DayTotal>;
  for (const key of KEYS) {
    const known = portions.map((item) => item[key]).filter((value) => value !== null);
    const value = known.length ? known.reduce((sum, item) => sum + Math.round(item * SCALE), 0) / SCALE : null;
    totals[key] = { value, missing: portions.length - known.length };
  }
  return totals;
}

/** Die Einträge eines Tages wie „2026-01-15“. Es zählt der Tag am Ort des Eintrags, nicht der, an dem man gerade ist. */
export function onDay<T extends { occurredAt: Date | string; timeZone: string }>(items: T[], day: string) {
  return items.filter((item) => localTime(new Date(item.occurredAt), item.timeZone).slice(0, 10) === day);
}

// Technische Grenzen gegen Tippfehler, keine Empfehlungen.
const goalLimits = { kcal: 20000, protein: 2000, fat: 2000, carbohydrates: 2000, water: 20000 };

export type GoalKey = keyof typeof goalLimits;
export type Goals = Record<GoalKey, number | null>;

/** Tagesziele als getippter Text: kcal, Gramm, Wasser in ml. Leer heißt kein Ziel. */
export function parseGoals(input: unknown): { goals: Goals } | { errors: Partial<Record<GoalKey, string>> } {
  const draft = (typeof input === "object" && input !== null ? input : {}) as Partial<Record<GoalKey, unknown>>;
  const goals = {} as Goals;
  const errors: Partial<Record<GoalKey, string>> = {};
  for (const [key, max] of Object.entries(goalLimits) as [GoalKey, number][]) {
    const value = draft[key] ?? "";
    const text = typeof value === "string" ? value.trim() : null;
    goals[key] = text ? Number(text) : null;
    if (text === "") continue;
    if (text === null || !/^\d+$/.test(text) || goals[key]! < 1 || goals[key]! > max) errors[key] = `Gib eine ganze Zahl von 1 bis ${max} ein.`;
  }
  return Object.keys(errors).length ? { errors } : { goals };
}

/** Anteil am Ziel (über 1 heißt darüber) und was bis dahin fehlt (negativ heißt darüber). */
export function compare(value: number | null, goal: number | null) {
  return value === null || goal === null ? null : { share: value / goal, left: goal - value };
}

export type Shares = { protein: number; fat: number; carbohydrates: number };

/** Anteile nach Gramm, fürs Bild. Fehlt eine Angabe, gibt es keine Aufteilung: Unbekannt sähe sonst aus wie 0. */
export function macroShares({ protein, fat, carbohydrates }: Pick<Nutrients, keyof Shares>): Shares | null {
  if (protein === null || fat === null || carbohydrates === null) return null;
  const sum = protein + fat + carbohydrates;
  return sum > 0 ? { protein: protein / sum, fat: fat / sum, carbohydrates: carbohydrates / sum } : null;
}
