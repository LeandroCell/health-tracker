import { isId } from "../tagebuch/eintrag";
import { isTimeZone } from "../tagebuch/zeit";
import { exerciseOf } from "./uebungen";
import { type Goal, isGoal } from "./ziel";

export type DoneSet = { exercise: string; set: number; reps?: number; weight?: number; seconds?: number; side?: "links" | "rechts" };
export type Workout = { id: string; startedAt: string; timeZone: string; seconds: number; name: string; program: string; goal: Goal; kcal: number | null; sets: DoneSet[] };

export const MAX_WEIGHT = 500, MAX_REPS = 200;
const MAX_SETS = 100, DAY = 86_400_000;
/** So lange darf ein Training auf dem Gerät gewartet haben. */
const MAX_AGE = 90 * DAY;
const RELOAD = "Dieses Training lässt sich nicht speichern.";

const isWhole = (value: unknown, low: number, high: number): value is number => Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
const isWeight = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= MAX_WEIGHT && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

function parseSet(input: unknown): DoneSet | null {
  const { exercise, set, reps, weight, seconds, side } = (input ?? {}) as Partial<DoneSet>;
  const known = typeof exercise === "string" ? exerciseOf(exercise) : undefined;
  if (!known || !isWhole(set, 1, MAX_SETS)) return null;
  if (side !== undefined && side !== "links" && side !== "rechts") return null;
  // Entweder Wiederholungen oder Sekunden, je nach Übung.
  if (known.timed) return isWhole(seconds, 1, 7200) && reps === undefined && weight === undefined ? { exercise: known.key, set, seconds, ...(side && { side }) } : null;
  if (!isWhole(reps, 0, MAX_REPS) || seconds !== undefined || (weight !== undefined && !isWeight(weight))) return null;
  return { exercise: known.key, set, reps, ...(weight !== undefined && { weight: Math.round(weight * 100) / 100 }) };
}

/** Prüft, was der Browser schickt. Danach gelten die Werte als sauber. */
export function parseWorkout(input: unknown, now: Date): { workout: Workout } | { error: string } {
  const { id, startedAt, timeZone, seconds, name, program, goal, kcal, sets } = (typeof input === "object" && input !== null ? input : {}) as Partial<Workout>;
  const start = typeof startedAt === "string" ? Date.parse(startedAt) : NaN;
  const age = now.getTime() - start;
  if (!isId(id) || !isTimeZone(timeZone) || !isGoal(goal) || !(age <= MAX_AGE && age >= -5 * 60_000)) return { error: RELOAD };
  if (!isWhole(seconds, 1, 43_200) || !(kcal === null || isWhole(kcal, 0, 5000))) return { error: RELOAD };
  if (typeof name !== "string" || !name.trim() || name.length > 60 || typeof program !== "string" || !/^[a-z]{1,20}$/.test(program)) return { error: RELOAD };
  if (!Array.isArray(sets) || sets.length < 1 || sets.length > MAX_SETS) return { error: RELOAD };
  const parsed = sets.map(parseSet);
  if (parsed.includes(null)) return { error: RELOAD };
  return { workout: { id, startedAt: new Date(start).toISOString(), timeZone, seconds, name: name.trim(), program, goal, kcal, sets: parsed as DoneSet[] } };
}

/** Eine Zahl aus dem Eingabefeld, mit Komma oder Punkt. `null` bei leerem Feld, `undefined`, wenn sie nicht passt. */
export function readNumber(text: string, kind: "weight" | "reps"): number | null | undefined {
  const clean = text.trim().replace(",", ".");
  if (!clean) return null;
  const value = /^\d{1,3}(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
  return (kind === "weight" ? isWeight(value) : isWhole(value, 0, MAX_REPS)) ? value : undefined;
}
