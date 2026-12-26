import type { Session, Step } from "./ablauf";
import type { DoneSet, Workout } from "./eingabe";
import type { PlanItem } from "./programme";
import { exerciseOf } from "./uebungen";

/** Bei diesen Übungen fragt die App nach dem Gewicht. Alles andere geht mit dem eigenen Körper oder nach der Uhr. */
export const isWeighted = (key: string) => ["barbell", "dumbbell", "machine", "cable", "kettlebell"].includes(exerciseOf(key)!.equipment);

/** Die Sätze der Übung aus dem letzten Training, in dem sie vorkam. */
export function lastSets(workouts: Workout[], exercise: string): DoneSet[] {
  const newest = workouts.filter(({ sets }) => sets.some((set) => set.exercise === exercise)).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  return newest?.sets.filter((set) => set.exercise === exercise) ?? [];
}

/** Beim letzten Mal in jedem Satz die obere Zahl geschafft. */
export const isReady = (last: DoneSet[], { sets, to }: PlanItem) => last.length >= sets && last.every(({ reps }) => reps !== undefined && reps >= to);

/** Womit der gerade geschaffte Satz vorausgefüllt ist: wie beim letzten Mal, oder wie eben, wenn das Gewicht heute ein anderes ist. */
function suggest(before: Session["log"], step: Step, steps: Step[], item: PlanItem, last: DoneSet[]) {
  const same = last.find(({ set }) => set === step.set) ?? last.at(-1);
  const reps = same?.reps ?? item.from;
  if (!isWeighted(step.exercise)) return { reps };
  const previous = before.findLast((entry) => steps[entry.step]!.item === step.item);
  const thenWeight = previous && last.find(({ set }) => set === steps[previous.step]!.set)?.weight;
  const weight = previous && previous.weight !== thenWeight ? previous.weight : same?.weight;
  return { reps, ...(weight !== undefined && { weight }) };
}

/** Trägt bei geschafften Sätzen ohne Angabe die Vorschläge ein. So gilt der vorausgefüllte Wert, auch wenn niemand tippt. */
export function fill(session: Session, steps: Step[], items: PlanItem[], workouts: Workout[]): Session {
  if (session.log.every(({ step, reps }) => steps[step]!.seconds || reps !== undefined)) return session;
  const log: Session["log"] = [];
  for (const entry of session.log) {
    const step = steps[entry.step]!;
    log.push(step.seconds || entry.reps !== undefined ? entry : { ...entry, ...suggest(log, step, steps, items[step.item]!, lastSets(workouts, step.exercise)) });
  }
  return { ...session, log };
}

/** Ändert den zuletzt geschafften Satz. Ohne `weight` ist das Gewicht unbekannt. */
export const enter = (session: Session, { reps, weight }: { reps: number; weight?: number }): Session =>
  ({ ...session, log: session.log.map((entry, index) => (index === session.log.length - 1 ? { step: entry.step, work: entry.work, rest: entry.rest, reps, ...(weight !== undefined && { weight }) } : entry)) });

/** Was gespeichert wird: jeder geschaffte Satz, übersprungene fehlen. */
export const setsOf = (session: Session, steps: Step[]): DoneSet[] => session.log.map(({ step, work, reps, weight }) => {
  const { exercise, set, side, seconds } = steps[step]!;
  if (seconds) return { exercise, set, seconds: Math.max(Math.round(work), 1), ...(side && { side }) };
  return { exercise, set, reps: reps ?? 0, ...(weight !== undefined && { weight }) };
});

export const kilos = (weight: number) => `${weight.toLocaleString("de-DE")} kg`;
/** „8 × 60 kg“, „12 Wdh.“ oder „45 Sek.“ */
export const setText = ({ reps, weight, seconds }: DoneSet) => (seconds !== undefined ? `${seconds} Sek.` : weight !== undefined ? `${reps} × ${kilos(weight)}` : `${reps} Wdh.`);
