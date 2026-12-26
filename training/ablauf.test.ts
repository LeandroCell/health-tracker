import { expect, test } from "vitest";
import { addRest, begin, counts, elapsed, finishSet, nextSet, pause, resume, skipExercise, stepsOf, stop, tick } from "./ablauf";
import { burned, metOf, restingRate } from "./kalorien";
import { muscleSets } from "./last";
import { type PlanItem, partsOf, programs } from "./programme";
import { catalog, exerciseOf } from "./uebungen";
import { withGoal } from "./ziel";

const items: PlanItem[] = [
  { exercise: "armkreisen", sets: 1, from: 45, to: 45, rest: 0 },
  { exercise: "liegestuetze", sets: 2, from: 8, to: 15, rest: 90 },
  { exercise: "seitstuetz", sets: 1, from: 30, to: 40, rest: 45 },
];
const steps = stepsOf(items);
const S = 1000;

test("Schritte: Seiten einzeln, Zeit zum Wechseln, unbekannte Übungen fallen weg", () => {
  expect(steps.map(({ exercise, set, side, seconds, rest }) => [exercise, set, side, seconds, rest])).toEqual([
    ["armkreisen", 1, undefined, 45, 15], ["liegestuetze", 1, undefined, undefined, 90], ["liegestuetze", 2, undefined, undefined, 90], ["seitstuetz", 1, "links", 40, 6], ["seitstuetz", 1, "rechts", 40, 45],
  ]);
  expect(stepsOf([{ exercise: "gibt-es-nicht", sets: 1, from: 1, to: 1, rest: 0 }])).toEqual([]);
});

test("Zeit läuft ab, Wiederholungen warten auf den Tipp, Pausen zählen mit", () => {
  let now = 0;
  let session = begin(now);
  expect(tick(session, steps, 44 * S)).toBe(session);
  session = tick(session, steps, (now = 45.2 * S));
  expect(session).toMatchObject({ phase: "rest", at: 0, log: [{ step: 0, work: 45 }] });
  session = addRest(session, 15);
  expect(tick(session, steps, now + 29 * S)).toBe(session);
  session = tick(session, steps, (now += 30 * S));
  expect(session).toMatchObject({ phase: "work", at: 1 });
  expect(session.log[0]!.rest).toBeCloseTo(30);
  expect(tick(session, steps, now + 9999 * S)).toBe(session);
  session = finishSet(session, steps, (now += 50 * S));
  session = nextSet(session, (now += 20 * S));
  expect(session.log[1]).toEqual({ step: 1, work: 50, rest: 20 });
});

test("lag das Handy weg, läuft nicht still das halbe Training durch", () => {
  const rest = tick(begin(0), steps, 600 * S);
  expect(rest).toMatchObject({ phase: "rest", at: 0, since: 600 * S });
  expect(rest.log[0]!.work).toBe(45);
});

test("unterbrechen hält die Uhr an", () => {
  const stopped = pause(begin(0), 10 * S);
  expect(elapsed(stopped, 500 * S)).toBe(10);
  expect(tick(stopped, steps, 500 * S)).toBe(stopped);
  expect(elapsed(resume(stopped, 500 * S), 505 * S)).toBe(15);
});

test("überspringen zählt nichts, auch aus der Pause heraus, und am Ende ist Schluss", () => {
  const second = skipExercise(begin(0), steps, 5 * S);
  expect(second).toMatchObject({ at: 1, phase: "work", log: [] });
  const resting = finishSet({ ...second, at: 2 }, steps, 30 * S);
  expect(skipExercise(resting, steps, 40 * S)).toMatchObject({ phase: "done", ended: 40 * S, log: [{ step: 2, work: 25, rest: 10 }] });
  expect(stop(resting, 35 * S)).toMatchObject({ phase: "done", log: [{ rest: 5 }] });
});

test("als Training zählt die Hälfte der Kraftsätze", () => {
  const log = [0, 1].map((step) => ({ step, work: 30, rest: 0 }));
  expect(counts({ ...begin(0), log }, steps, items)).toEqual({ all: 4, done: 1, enough: false });
  expect(counts({ ...begin(0), log: [...log, { step: 2, work: 30, rest: 0 }] }, steps, items).enough).toBe(true);
});

test("Kalorien: aus Ruheumsatz, Anstrengung und Dauer", () => {
  const body = { weight: 80, height: 180, age: 30 };
  expect(restingRate(body) * 1440).toBe(1780);
  expect(restingRate({ weight: 80, height: null, age: null }) * 60).toBe(80);
  const burpees = exerciseOf("burpees")!;
  // 10 Minuten bei 8 MET
  expect(burned([{ exercise: burpees, work: 400, rest: 200, planned: 200 }], body)).toEqual({ total: 99, extra: 87 });
  // Die Pause über den Plan hinaus zählt kaum
  expect(burned([{ exercise: burpees, work: 400, rest: 800, planned: 200 }], body).total).toBe(115);
  expect(burned([], body)).toEqual({ total: 0, extra: 0 });
  expect(burned([{ exercise: burpees, work: 600, rest: 0, planned: 0 }], { ...body, weight: 100 }).total).toBeGreaterThan(99);
  for (const exercise of catalog) expect(metOf(exercise)).toBeGreaterThanOrEqual(2.3);
});

test.each(programs)("Ziel Abnehmen für $name: gleiche Kraftübungen, kürzere Pausen, Ausdauer vor dem Dehnen", ({ key, days }) => {
  for (const { items } of days) {
    expect(withGoal(items, "build", key)).toBe(items);
    const lean = withGoal(items, "lose", key);
    const [before, after] = [partsOf(items), partsOf(lean)];
    expect(after.finish.length).toBeGreaterThan(0);
    expect(before.finish).toEqual([]);
    expect(after.work.map(({ exercise }) => exercise.key)).toEqual(before.work.map(({ exercise }) => exercise.key));
    after.work.forEach(({ item }, index) => {
      expect(item.rest).toBeLessThanOrEqual(before.work[index]!.item.rest);
      expect(item.rest).toBeGreaterThanOrEqual(30);
    });
    expect(lean.at(-1)).toEqual(items.at(-1));
    expect(muscleSets(lean)).toEqual(muscleSets(items));
  }
});
