import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { moves } from "./bewegungen";
import { ARM, LEG, partsOf, poseAt, solve } from "./skelett";
import { catalog } from "./uebungen";
import { videos } from "./videos";

test("jede Übung wird vorgemacht, im Video oder von der Figur", () => {
  for (const { key } of catalog) expect(videos.has(key) !== key in moves, key).toBe(true);
  for (const key of [...videos, ...Object.keys(moves)]) expect(catalog.some((exercise) => exercise.key === key), key).toBe(true);
  for (const key of videos) for (const type of ["mp4", "jpg"]) expect(existsSync(`public/uebungen/${key}.${type}`), key).toBe(true);
});

test.each(Object.entries(moves))("%s: Hände und Füße sind erreichbar, nichts steckt im Boden", (_, move) => {
  move.poses.forEach((pose, number) => {
    solve(pose).sides.forEach(({ shoulder, socket }, side) => {
      const gap = (from: number[], to: number[]) => Math.hypot(...from.map((value, axis) => value - to[axis]!));
      expect(gap(shoulder, pose.hands[side]!), `Stellung ${number}, Hand ${side}`).toBeLessThanOrEqual(ARM[0] + ARM[1] + 4);
      expect(gap(socket, pose.feet[side]!), `Stellung ${number}, Fuß ${side}`).toBeLessThanOrEqual(LEG[0] + LEG[1] + 4);
    });
  });
  const length = move.poses.length * move.pace;
  for (let step = 0; step < 24; step++) for (const { a, b } of partsOf(solve(poseAt(move, (length * step) / 24)))) for (const [x, y, z] of [a, b]) {
    expect(Number.isFinite(x + y + z)).toBe(true);
    expect(y, `Schritt ${step}`).toBeGreaterThan(-2);
  }
});
