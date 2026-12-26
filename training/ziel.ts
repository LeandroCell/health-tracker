import type { PlanItem } from "./programme";
import { exerciseOf } from "./uebungen";

export const goals = {
  build: { name: "Muskeln aufbauen", about: "Schwer, wenige Wiederholungen, lange Pausen." },
  lose: { name: "Abnehmen", about: "Mehr Wiederholungen, kurze Pausen, am Ende Ausdauer." },
} as const;
export type Goal = keyof typeof goals;
export const parseGoal = (value: unknown) => (isGoal(value) ? value : null);
export const isGoal = (value: unknown): value is Goal => value === "build" || value === "lose";

const finishers: Record<string, PlanItem[]> = {
  gym: [{ exercise: "fahrrad", sets: 1, from: 900, to: 900, rest: 60, finish: true }],
  zuhause: [
    { exercise: "hampelmann", sets: 4, from: 40, to: 40, rest: 15, finish: true },
    { exercise: "knieheben", sets: 4, from: 40, to: 40, rest: 15, finish: true },
  ],
};

/**
 * Richtet einen Tag nach dem Ziel aus. Die Pläne sind für Muskelaufbau geschrieben.
 * Zum Abnehmen bleiben die Übungen, die Pausen werden kürzer, mit Gerät steigen die Wiederholungen, und vor dem Dehnen kommt Ausdauer dazu.
 */
export function withGoal(items: PlanItem[], goal: Goal, program: string): PlanItem[] {
  if (goal === "build") return items;
  const eased = items.map((item) => {
    const exercise = exerciseOf(item.exercise);
    if (!exercise || exercise.group) return item;
    const more = exercise.timed || exercise.equipment === "body" ? 0 : 4;
    return { ...item, from: item.from + more, to: item.to + more, rest: Math.max(30, Math.round((item.rest * 0.6) / 15) * 15) };
  });
  const stretch = eased.findIndex(({ exercise }) => exerciseOf(exercise)?.group === "stretch");
  return eased.toSpliced(stretch < 0 ? eased.length : stretch, 0, ...(finishers[program] ?? []));
}
