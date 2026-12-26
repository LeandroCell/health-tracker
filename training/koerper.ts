import type { Muscle } from "./muskeln";

/**
 * Der Körper als Zahlen. Einheit ist eine Kopfhöhe, y zählt vom Boden nach oben, x von der Mitte nach außen.
 * Es gibt nur eine Hälfte, die andere ist gespiegelt. Bild, einfache Figur und Tippflächen entstehen alle hieraus.
 */
export type Side = "front" | "back";
export type Shape = { side: Side; muscle: Muscle | null; from: [number, number]; to: [number, number]; radius: [number, number]; twist: number };
export const HEIGHT = 8.35;
/** Mitte der Figuren links und rechts der Bildmitte. */
export const APART = 2.15;
export const GROUND = 0.12;

const s = (side: Side, muscle: Muscle | null, x1: number, y1: number, x2: number, y2: number, r1: number, r2: number, twist: number): Shape =>
  ({ side, muscle, from: [x1, y1], to: [x2, y2], radius: [r1, r2], twist });

/** Von hinten nach vorn: Was später kommt, liegt oben. */
export const shapes: Shape[] = [
  s("front", "traps", 0.10, 6.62, 0.86, 6.30, 0.13, 0.12, 3),
  s("front", "chest", 0.06, 5.62, 0.94, 5.98, 0.36, 0.30, 6),
  s("front", "shoulders", 0.98, 6.34, 1.24, 5.40, 0.27, 0.24, 4),
  s("front", "biceps", 1.12, 5.72, 1.40, 4.80, 0.20, 0.18, 2),
  s("front", "forearms", 1.36, 4.98, 1.68, 3.86, 0.21, 0.12, 3),
  s("front", "obliques", 0.72, 5.36, 0.52, 4.02, 0.12, 0.19, 5),
  s("front", "abs", -0.02, 5.24, 0.36, 5.20, 0.15, 0.15, 1),
  s("front", "abs", -0.02, 4.92, 0.35, 4.90, 0.15, 0.145, 1),
  s("front", "abs", -0.02, 4.60, 0.33, 4.60, 0.15, 0.14, 1),
  s("front", "abs", 0.10, 4.48, 0.12, 3.66, 0.15, 0.09, 1),
  s("front", "adductors", 0.16, 3.62, 0.32, 2.55, 0.15, 0.10, 3),
  s("front", "quads", 0.72, 3.98, 0.68, 2.40, 0.20, 0.17, 3),
  s("front", "quads", 0.36, 3.10, 0.36, 2.26, 0.14, 0.17, 2),
  s("front", "quads", 0.48, 3.98, 0.53, 2.42, 0.18, 0.16, 2),
  s("front", "calves", 0.70, 1.98, 0.56, 0.80, 0.13, 0.07, 2),
  s("front", "calves", 0.37, 1.98, 0.43, 0.90, 0.12, 0.07, 2),
  s("back", "lats", 0.76, 5.72, 0.12, 4.40, 0.36, 0.24, 8),
  s("back", "triceps", 1.12, 5.74, 1.38, 4.80, 0.21, 0.17, 2),
  s("back", "rearShoulders", 0.30, 5.92, 0.98, 5.78, 0.18, 0.15, 4),
  s("back", "traps", 0.09, 6.86, 0.06, 4.86, 0.20, 0.10, 5),
  s("back", "traps", 0.06, 6.52, 0.94, 6.22, 0.19, 0.16, 4),
  s("back", "rearShoulders", 0.98, 6.32, 1.22, 5.46, 0.26, 0.23, 4),
  s("back", "forearms", 1.36, 4.98, 1.68, 3.86, 0.21, 0.12, 3),
  s("back", "lowerBack", 0.12, 5.02, 0.16, 4.02, 0.11, 0.14, 2),
  s("back", "adductors", 0.20, 3.40, 0.26, 2.70, 0.13, 0.09, 3),
  s("back", "hamstrings", 0.36, 3.62, 0.37, 2.08, 0.20, 0.14, 3),
  s("back", "hamstrings", 0.68, 3.62, 0.64, 2.10, 0.20, 0.13, 3),
  s("back", "glutes", 0.20, 4.10, 0.60, 3.60, 0.36, 0.36, 6),
  s("back", "calves", 0.36, 2.06, 0.44, 1.00, 0.19, 0.09, 3),
  s("back", "calves", 0.67, 2.04, 0.55, 1.04, 0.18, 0.09, 3),
];

/** Zur Mitte hin dick, an den Enden schmal. Dieselbe Formel steht im Shader. */
const swell = (t: number) => 0.3 + 0.7 * Math.sin(Math.PI * (0.05 + 0.9 * t)) ** 0.6;

/** Abstand zum Rand der Form, innen negativ. */
function distance({ from: [ax, ay], to: [bx, by], radius: [ra, rb] }: Shape, x: number, y: number) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0), 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t) - (ra + (rb - ra) * t) * swell(t);
}

/** Der oberste Muskel an der Stelle, sonst der nächste innerhalb von `reach`. x zählt von der Mitte der Figur. */
export function muscleAt(side: Side, x: number, y: number, reach: number): Muscle | null {
  let best: Muscle | null = null;
  let least = reach;
  for (const shape of shapes) {
    if (shape.side !== side) continue;
    const gap = Math.max(distance(shape, Math.abs(x), y), 0);
    if (gap <= least) [best, least] = [shape.muscle, gap];
  }
  return best;
}
