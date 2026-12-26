import { expect, test } from "vitest";
import { muscleAt, shapes } from "./koerper";
import { muscleKeys } from "./muskeln";

test("jeder Muskel hat eine Form und lässt sich links und rechts antippen", () => {
  const found = new Set<string | null>();
  for (const { side, from, to } of shapes) {
    const [x, y] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    expect(muscleAt(side, -x, y, 0)).toBe(muscleAt(side, x, y, 0));
    found.add(muscleAt(side, x, y, 0));
  }
  expect([...found].sort()).toEqual([...muscleKeys].sort());
});

test("bekannte Stellen", () => {
  expect(muscleAt("front", 0.5, 5.8, 0)).toBe("chest");
  expect(muscleAt("back", 0.4, 3.85, 0)).toBe("glutes");
  expect(muscleAt("front", 0.1, 4.9, 0)).toBe("abs");
});

test("daneben: knapp zählt noch, weit weg nicht", () => {
  expect(muscleAt("front", 1.9, 4.3, 0)).toBeNull();
  expect(muscleAt("front", 1.9, 4.3, 0.4)).toBe("forearms");
  expect(muscleAt("front", 2.1, 7.8, 0.4)).toBeNull();
});
