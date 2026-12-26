import type { Done } from "./kalorien";
import { type PlanItem, workOf } from "./programme";
import { exerciseOf } from "./uebungen";

/** Ein Satz. Bei `seconds` läuft die Uhr rückwärts, sonst endet er mit einem Tipp. */
export type Step = { item: number; exercise: string; set: number; sets: number; side?: "links" | "rechts"; seconds?: number; rest: number };
/** `reps` und `weight` gibt es nur bei Übungen, die nicht nach der Uhr gehen. */
export type Entry = { step: number; work: number; rest: number; reps?: number; weight?: number };
/** Zeiten in Millisekunden. `since` ist der Beginn des Abschnitts, Unterbrechungen verschieben ihn. */
export type Session = { at: number; phase: "work" | "rest" | "done"; since: number; extra: number; started: number; ended?: number; paused?: number; log: Entry[] };

/** Zeit zum Umbauen, wenn der Plan zwischen zwei Übungen keine Pause nennt, und zum Seitenwechsel. */
const CHANGE = 15, TURN = 6;

export function stepsOf(items: PlanItem[]): Step[] {
  const steps = items.flatMap(({ exercise, sets, to, rest }, item) => {
    const known = exerciseOf(exercise);
    if (!known) return [];
    return Array.from({ length: sets }, (_, index) => index + 1).flatMap((set): Step[] => {
      const step: Step = { item, exercise, set, sets, rest: set < sets ? rest : Math.max(rest, CHANGE), ...(known.timed && { seconds: to }) };
      return known.timed && known.sides ? [{ ...step, side: "links", rest: TURN }, { ...step, side: "rechts" }] : [step];
    });
  });
  return steps;
}

export const begin = (now: number): Session => ({ at: 0, phase: "work", since: now, extra: 0, started: now, log: [] });

/** So viele Sekunden läuft der Abschnitt schon. */
export const elapsed = ({ since, paused }: Session, now: number) => Math.max((paused ?? now) - since, 0) / 1000;
/** Länge des Abschnitts, wenn sie feststeht. */
export const lengthOf = (session: Session, steps: Step[]) => (session.phase === "rest" ? steps[session.at]!.rest + session.extra : session.phase === "work" ? steps[session.at]!.seconds : undefined);

/** Der Satz ist geschafft: Pause, oder nach dem letzten das Ende. */
export function finishSet(session: Session, steps: Step[], now: number): Session {
  if (session.phase !== "work") return session;
  const step = steps[session.at]!;
  const work = Math.min(elapsed(session, now), step.seconds ?? Infinity);
  const log = [...session.log, { step: session.at, work, rest: 0 }];
  const next = { ...session, log, since: now, extra: 0, paused: undefined };
  return session.at + 1 < steps.length ? { ...next, phase: "rest" } : { ...next, phase: "done", ended: now };
}

/** Pause vorbei. */
export function nextSet(session: Session, now: number): Session {
  if (session.phase !== "rest") return session;
  const rest = elapsed(session, now);
  return { ...session, log: session.log.map((entry, index) => (index === session.log.length - 1 ? { ...entry, rest } : entry)), at: session.at + 1, phase: "work", since: now, extra: 0, paused: undefined };
}

/** Was die Uhr von selbst tut. Gibt dieselbe Sitzung zurück, wenn nichts ansteht. */
export function tick(session: Session, steps: Step[], now: number): Session {
  const length = lengthOf(session, steps);
  if (session.paused !== undefined || length === undefined || elapsed(session, now) < length) return session;
  return session.phase === "work" ? finishSet(session, steps, now) : nextSet(session, now);
}

/** Lässt den Rest der Übung aus. Übersprungene Sätze zählen nicht. */
export function skipExercise(session: Session, steps: Step[], now: number): Session {
  // In der Pause geht es um die nächste Übung.
  const from = session.phase === "rest" ? session.at + 1 : session.at;
  const next = steps.findIndex(({ item }, index) => index > from && item !== steps[from]!.item);
  const settled = nextSet(session, now);
  return next < 0 ? { ...settled, phase: "done", ended: now, paused: undefined } : { ...settled, at: next, phase: "work", since: now, extra: 0, paused: undefined };
}

export const addRest = (session: Session, seconds: number): Session => (session.phase === "rest" ? { ...session, extra: session.extra + seconds } : session);
export const pause = (session: Session, now: number): Session => ({ ...session, paused: now });
export const resume = (session: Session, now: number): Session => (session.paused === undefined ? session : { ...session, since: session.since + now - session.paused, paused: undefined });
export const stop = (session: Session, now: number): Session => ({ ...nextSet(session, now), phase: "done", ended: now, paused: undefined });

/** Was bisher geschafft ist, samt dem laufenden Abschnitt. Grundlage für die Kalorien. */
export function doneOf(session: Session, steps: Step[], now: number): Done[] {
  const running = elapsed(session, now);
  const log = session.phase === "work" ? [...session.log, { step: session.at, work: Math.min(running, steps[session.at]!.seconds ?? Infinity), rest: 0 }]
    : session.phase === "rest" ? session.log.map((entry, index) => (index === session.log.length - 1 ? { ...entry, rest: running } : entry)) : session.log;
  return log.map(({ step, work, rest }) => ({ exercise: exerciseOf(steps[step]!.exercise)!, work, rest, planned: steps[step]!.rest }));
}
/** Dasselbe für ein Training, das noch bevorsteht. */
export const forecast = (items: PlanItem[]): Done[] => items.flatMap((item) => {
  const exercise = exerciseOf(item.exercise);
  const rest = item.rest * (item.sets - 1) + CHANGE;
  return exercise ? [{ exercise, work: item.sets * workOf(item), rest, planned: rest }] : [];
});

const isMain = (step: Step, items: PlanItem[]) => !exerciseOf(step.exercise)!.group && !items[step.item]!.finish;
/** Als Training zählt, wer mindestens die Hälfte der Kraftsätze geschafft hat. */
export function counts({ log }: Session, steps: Step[], items: PlanItem[]) {
  const all = steps.filter((step) => isMain(step, items)).length;
  const done = log.filter(({ step }) => isMain(steps[step]!, items)).length;
  return { all, done, enough: done * 2 >= all };
}
