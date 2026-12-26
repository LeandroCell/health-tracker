import { expect, test } from "vitest";
import { type Session, begin, finishSet, nextSet, skipExercise, stepsOf } from "./ablauf";
import { type Workout, parseWorkout, readNumber } from "./eingabe";
import type { PlanItem } from "./programme";
import { enter, fill, isReady, lastSets, setText, setsOf } from "./saetze";

// Alle Trainings sind erfunden.
const NOW = new Date("2026-01-15T18:00:00Z");
const items: PlanItem[] = [
  { exercise: "armkreisen", sets: 1, from: 45, to: 45, rest: 0 },
  { exercise: "bankdruecken", sets: 3, from: 6, to: 8, rest: 150 },
  { exercise: "klimmzuege", sets: 2, from: 6, to: 10, rest: 150 },
];
const steps = stepsOf(items);
const workout = (change: Partial<Workout> = {}): Workout => ({
  id: "00000000-0000-4000-8000-0000000000a1", startedAt: "2026-01-15T17:00:00.000Z", timeZone: "Europe/Berlin", seconds: 3600, name: "Oberkörper A", program: "gym", goal: "build", kcal: 310,
  sets: [{ exercise: "bankdruecken", set: 1, reps: 8, weight: 60 }], ...change,
});
const bench = (...sets: [number, number][]) => sets.map(([reps, weight], index) => ({ exercise: "bankdruecken", set: index + 1, reps, weight }));
/** Schafft so viele Sätze und füllt nach jedem aus. `edit` ändert den Satz mit dieser Nummer in der Pause. */
function run(count: number, history: Workout[], edit: Record<number, { reps: number; weight?: number }> = {}) {
  let session: Session = begin(0);
  for (let done = 1; done <= count; done++) {
    if (session.phase === "rest") session = nextSet(session, done * 100_000 - 50_000);
    session = fill(finishSet(session, steps, done * 100_000), steps, items, history);
    const change = edit[done];
    if (change) session = enter(session, change);
  }
  return session;
}

test("ohne früheres Training gilt die untere Zahl aus dem Plan, und das Gewicht bleibt unbekannt", () => {
  expect(setsOf(run(6, []), steps)).toEqual([
    { exercise: "armkreisen", set: 1, seconds: 45 },
    ...[1, 2, 3].map((set) => ({ exercise: "bankdruecken", set, reps: 6 })),
    ...[1, 2].map((set) => ({ exercise: "klimmzuege", set, reps: 6 })),
  ]);
});

test("vorausgefüllt wie beim letzten Mal, Satz für Satz, aus dem neuesten Training mit dieser Übung", () => {
  const history = [
    workout({ startedAt: "2026-01-08T17:00:00.000Z", sets: bench([5, 50], [5, 50], [5, 50]) }),
    workout({ startedAt: "2026-01-12T17:00:00.000Z", sets: bench([8, 60], [7, 65], [6, 70]) }),
    workout({ startedAt: "2026-01-14T17:00:00.000Z", sets: [{ exercise: "luftkniebeuge", set: 1, reps: 20 }] }),
  ];
  expect(lastSets(history, "bankdruecken")).toEqual(bench([8, 60], [7, 65], [6, 70]));
  expect(lastSets(history, "klimmzuege")).toEqual([]);
  expect(setsOf(run(4, history), steps).slice(1)).toEqual(bench([8, 60], [7, 65], [6, 70]));
});

test("ein heute geändertes Gewicht gilt für die nächsten Sätze, die Wiederholungen nicht", () => {
  const history = [workout({ sets: bench([8, 60], [8, 60], [8, 60]) })];
  expect(setsOf(run(4, history, { 2: { reps: 5, weight: 62.5 } }), steps).slice(1)).toEqual(bench([5, 62.5], [8, 62.5], [8, 62.5]));
  expect(setsOf(run(4, [], { 2: { reps: 7, weight: 40 } }), steps).slice(1)).toEqual(bench([7, 40], [6, 40], [6, 40]));
});

test("die Eingabe gehört zum richtigen Satz, auch nach dem Auslassen", () => {
  const session = run(2, [], { 2: { reps: 7, weight: 40 } });
  const later = fill(finishSet(skipExercise(nextSet(session, 300_000), steps, 310_000), steps, 320_000), steps, items, []);
  expect(setsOf(later, steps).slice(1)).toEqual([{ exercise: "bankdruecken", set: 1, reps: 7, weight: 40 }, { exercise: "klimmzuege", set: 1, reps: 6 }]);
  expect(fill(later, steps, items, [])).toBe(later);
});

test("Zeit für mehr ist es nur, wenn jeder Satz die obere Zahl erreicht hat", () => {
  expect(isReady(bench([8, 60], [8, 60], [9, 60]), items[1]!)).toBe(true);
  expect(isReady(bench([8, 60], [8, 60], [7, 60]), items[1]!)).toBe(false);
  expect(isReady(bench([8, 60], [8, 60]), items[1]!)).toBe(false);
  expect(isReady([], items[1]!)).toBe(false);
});

test("Texte je Satz", () => {
  expect([{ reps: 8, weight: 62.5 }, { reps: 12 }, { seconds: 45 }].map((set) => setText({ exercise: "x", set: 1, ...set }))).toEqual(["8 × 62,5 kg", "12 Wdh.", "45 Sek."]);
});

test("Zahlen aus dem Eingabefeld", () => {
  expect(["62,5", "62.5", " 60 ", "0", "500", "", "500,5", "60,125", "-5", "x"].map((text) => readNumber(text, "weight"))).toEqual([62.5, 62.5, 60, 0, 500, null, undefined, undefined, undefined, undefined]);
  expect(["8", "200", "", "201", "7,5"].map((text) => readNumber(text, "reps"))).toEqual([8, 200, null, undefined, undefined]);
});

test("ein sauberes Training bleibt, wie es ist, fremde Felder fallen weg", () => {
  expect(parseWorkout({ ...workout(), person_id: "x", sets: [{ ...workout().sets[0], notiz: "x" }] }, NOW)).toEqual({ workout: workout() });
});

test("jede Grenze: erlaubt und knapp daneben", () => {
  const set = (change: object) => ({ sets: [{ exercise: "bankdruecken", set: 1, reps: 8, ...change }] as Workout["sets"] });
  const timed = (change: object) => ({ sets: [{ exercise: "armkreisen", set: 1, seconds: 45, ...change }] as Workout["sets"] });
  const many = (count: number) => ({ sets: Array.from({ length: count }, (_, index) => ({ exercise: "bankdruecken", set: (index % 9) + 1, reps: 1 })) });
  const good: Partial<Workout>[] = [
    { seconds: 1 }, { seconds: 43_200 }, { kcal: null }, { kcal: 0 }, { kcal: 5000 }, { goal: "lose" }, { startedAt: "2026-01-15T18:05:00Z" }, { startedAt: "2025-10-18T18:00:00Z" }, many(100),
    set({ weight: 0 }), set({ weight: 500 }), set({ weight: 0.1 + 0.2 }), set({ weight: 62.25 }), set({ reps: 0 }), set({ reps: 200 }), timed({}), timed({ seconds: 7200, side: "links" }),
  ];
  for (const change of good) expect(parseWorkout(workout(change), NOW), JSON.stringify(change).slice(0, 80)).toHaveProperty("workout");
  const bad: object[] = [
    { id: "x" }, { timeZone: "Mond/Krater" }, { seconds: 0 }, { seconds: 43_201 }, { seconds: 1.5 }, { kcal: 5001 }, { kcal: undefined }, { goal: "x" }, { name: " " }, { name: "x".repeat(61) }, { program: "Gym" },
    { startedAt: "2026-01-15T18:06:00Z" }, { startedAt: "2025-10-16T18:00:00Z" }, { startedAt: "gestern" }, { sets: [] }, { sets: {} }, many(101),
    set({ weight: 500.5 }), set({ weight: -1 }), set({ weight: 60.125 }), set({ weight: "60" }), set({ reps: 201 }), set({ reps: undefined }), set({ seconds: 5 }), set({ exercise: "erfunden" }), set({ set: 0 }),
    timed({ seconds: 0 }), timed({ seconds: 7201 }), timed({ reps: 5 }), timed({ side: "oben" }),
  ];
  for (const change of bad) expect(parseWorkout({ ...workout(), ...change }, NOW), JSON.stringify(change).slice(0, 80)).toHaveProperty("error");
  for (const value of [null, undefined, "x", 5]) expect(parseWorkout(value, NOW)).toHaveProperty("error");
});
