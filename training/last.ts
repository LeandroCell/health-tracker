import type { Load, Muscle } from "./muskeln";
import type { PlanItem } from "./programme";
import { type Exercise, exerciseOf } from "./uebungen";

/** Sätze je Muskel. Ein Satz zählt für Hauptmuskeln ganz, für helfende halb. */
export function muscleSets(items: PlanItem[]): Load {
  const sum: Load = {};
  for (const { exercise, sets, finish } of items) {
    const known = exerciseOf(exercise);
    if (!known || known.group || finish) continue;
    for (const muscle of known.main) sum[muscle] = (sum[muscle] ?? 0) + sets;
    for (const muscle of known.support) sum[muscle] = (sum[muscle] ?? 0) + sets / 2;
  }
  return sum;
}

/** Der stärkste Muskel leuchtet voll, die anderen im Verhältnis dazu. */
export function planLoad(items: PlanItem[]): Load {
  const sum = muscleSets(items);
  const most = Math.max(...Object.values(sum));
  return Object.fromEntries(Object.entries(sum).map(([muscle, value]) => [muscle, value / most]));
}

export const exerciseLoad = ({ main, support }: Pick<Exercise, "main" | "support">): Load =>
  Object.fromEntries([...support.map((muscle) => [muscle, 0.42]), ...main.map((muscle) => [muscle, 1])]);

/** Die am stärksten geforderten Muskeln, der stärkste zuerst. */
export const topMuscles = (load: Load, count: number) =>
  (Object.entries(load) as [Muscle, number][]).sort((a, b) => b[1] - a[1]).slice(0, count).map(([muscle]) => muscle);
