import { expect, test } from "vitest";
import { exerciseLoad, planLoad, topMuscles } from "./last";
import { muscleKeys } from "./muskeln";
import { amountText, minutesOf, partsOf, programs } from "./programme";
import { catalog, exerciseOf, findExercises } from "./uebungen";

const names = (filter: Parameters<typeof findExercises>[1]) => findExercises(catalog, filter).map(({ name }) => name);

test("Kennungen sind eindeutig, und Verweise führen zu einer Übung", () => {
  expect(new Set(catalog.map(({ key }) => key)).size).toBe(catalog.length);
  expect(new Set(catalog.map(({ name }) => name)).size).toBe(catalog.length);
  for (const { key, easier, harder } of catalog) {
    expect(key).toMatch(/^[a-z0-9-]{1,40}$/);
    for (const other of [easier, harder]) if (other) expect(exerciseOf(other), `${key} → ${other}`).toBeDefined();
  }
});

test("Muskeln: höchstens vier Haupt, nie doppelt, und jeder ist in zwei Übungen dran", () => {
  for (const { key, main, support } of catalog) {
    expect(main.length, key).toBeGreaterThan(0);
    expect(main.length, key).toBeLessThanOrEqual(4);
    expect(support.length, key).toBeLessThanOrEqual(6);
    expect(new Set([...main, ...support]).size, key).toBe(main.length + support.length);
  }
  for (const muscle of muscleKeys) expect(catalog.filter(({ main, group }) => !group && main.includes(muscle)).length, muscle).toBeGreaterThanOrEqual(2);
});

test("eine leichtere oder schwerere Variante ohne Geräte braucht auch keine", () => {
  for (const { key, equipment, easier, harder } of catalog) {
    if (equipment === "body") for (const other of [easier, harder]) if (other) expect(exerciseOf(other)!.equipment, key).toBe("body");
  }
});

test("suchen: Groß und klein und Umlaute sind egal", () => {
  for (const text of ["bankdrü", "BANKDRU", " bankdrücken "]) expect(names({ text })).toContain("Bankdrücken");
  expect(names({ text: "rudern kabel" })).toEqual(["Rudern am Kabel"]);
  expect(names({ text: "gibt es nicht" })).toEqual([]);
  expect(names({})).toHaveLength(catalog.length);
});

test("nach Muskeln: beide getroffen steht vorn, helfende zählen nicht", () => {
  const found = findExercises(catalog, { muscles: ["quads", "glutes"] });
  expect(found[0]!.main).toEqual(expect.arrayContaining(["quads", "glutes"]));
  expect(found.every(({ main }) => main.includes("quads") || main.includes("glutes"))).toBe(true);
  expect(findExercises(catalog, { muscles: ["biceps"], bodyOnly: true }).map(({ key }) => key)).toEqual(["bein-curls"]);
});

test("Last: helfende zählen halb, der stärkste Muskel leuchtet voll", () => {
  const item = (exercise: string, sets: number) => ({ exercise, sets, from: 8, to: 12, rest: 90 });
  expect(planLoad([item("bankdruecken", 4), item("trizepsdruecken", 2)])).toEqual({ chest: 1, triceps: 1, shoulders: 0.5, forearms: 0.25 });
  expect(planLoad([])).toEqual({});
  expect(planLoad([item("gibt-es-nicht", 3), item("hampelmann", 3)])).toEqual({});
  expect(exerciseLoad(exerciseOf("bankdruecken")!)).toEqual({ chest: 1, triceps: 0.42, shoulders: 0.42 });
  expect(topMuscles({ abs: 0.2, chest: 1, lats: 0.6 }, 2)).toEqual(["chest", "lats"]);
});

test.each(programs)("Programm $name: vollständig, in sinnvollen Grenzen und in der richtigen Reihenfolge", ({ days }) => {
  expect(days).toHaveLength(4);
  const trained = new Set<string>();
  for (const { name, items } of days) {
    expect(new Set(items.map(({ exercise }) => exercise)).size, name).toBe(items.length);
    expect(items.length, name).toBeLessThanOrEqual(20);
    const { warmup, work, stretch, sets } = partsOf(items);
    expect([...warmup, ...work, ...stretch].map(({ item }) => item), name).toEqual(items);
    expect(warmup.length, name).toBeGreaterThanOrEqual(2);
    expect(stretch.length, name).toBeGreaterThanOrEqual(2);
    expect(work.length, name).toBeGreaterThanOrEqual(8);
    expect(sets, name).toBeLessThanOrEqual(30);
    expect(minutesOf(items), name).toBeGreaterThanOrEqual(35);
    expect(minutesOf(items), name).toBeLessThanOrEqual(100);
    for (const { item, exercise } of work) {
      expect(item.from, exercise.key).toBeLessThanOrEqual(item.to);
      expect(item.rest % 15, exercise.key).toBe(0);
      for (const muscle of exercise.main) trained.add(muscle);
    }
  }
  expect([...trained].sort()).toEqual([...muscleKeys].sort());
});

test("Zuhause braucht wirklich nichts außer dem eigenen Körper", () => {
  const home = programs.find(({ key }) => key === "zuhause")!;
  for (const { items } of home.days) for (const { exercise } of items) {
    const { equipment, how } = exerciseOf(exercise)!;
    expect(equipment, exercise).toBe("body");
    expect(how, exercise).not.toMatch(/\b(bank|stuhl|wand|tür|tisch|handtuch|kabel|hanteln?|seil)\b/i);
  }
});

test("Mengen als Text", () => {
  const text = (key: string, sets: number, from: number, to: number, rest: number) => amountText({ exercise: key, sets, from, to, rest }, exerciseOf(key)!);
  expect(text("bankdruecken", 4, 6, 8, 150)).toBe("4 × 6–8, Pause 2:30");
  expect(text("rudergeraet", 1, 300, 300, 0)).toBe("5 Min.");
  expect(text("armkreisen", 1, 45, 45, 0)).toBe("45 Sek.");
  expect(text("seitstuetz", 3, 30, 45, 45)).toBe("3 × 30–45 Sek. je Seite, Pause 0:45");
});
