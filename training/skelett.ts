import type { Move, Pose, Vec } from "./bewegungen";
import type { Muscle } from "./muskeln";

/** Rechnet aus einer Stellung alle Gelenke und daraus die Körperteile. */
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): Vec => {
  const size = Math.hypot(...a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};
const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const RAD = Math.PI / 180;
export const ARM = [29, 27] as const, LEG = [44, 44] as const;
const NECK = 48, SHOULDER = 18, HIP = 9.5;

/** Zwei Knochen von `from` nach `to`. Das Gelenk dazwischen weicht in Richtung `pole` aus. */
function bend(from: Vec, to: Vec, [first, second]: readonly [number, number], pole: Vec): { joint: Vec; end: Vec; out: Vec } {
  const along = unit(add(to, from, -1));
  const far = Math.min(Math.max(Math.hypot(...add(to, from, -1)), Math.abs(first - second) + 6), first + second - 0.2);
  const out = unit(add(pole, along, -dot(pole, along)));
  const part = (first * first - second * second + far * far) / (2 * far);
  const joint = add(add(from, along, part), out, Math.sqrt(Math.max(first * first - part * part, 0)));
  // Knie und Ellenbogen gleiten höchstens am Boden entlang.
  joint[1] = Math.max(joint[1], 5);
  return { joint, end: add(from, along, far), out };
}

const flip = (v: Vec, side: number): Vec => [v[0], v[1], v[2] * side];
export type Joints = ReturnType<typeof solve>;
export function solve({ hip, lean, roll = 0, twist = 0, hands, feet, elbow = [-1, -0.3, 0.35], knee = [1, 0, 0.12], toe }: Pose) {
  const up: Vec = [Math.sin(lean * RAD), Math.cos(lean * RAD), 0];
  const ahead: Vec = [Math.cos(lean * RAD), -Math.sin(lean * RAD), 0];
  const turn = (angle: number) => {
    const [c, s] = [Math.cos(angle * RAD), Math.sin(angle * RAD)];
    return { front: add([ahead[0] * c, ahead[1] * c, 0], [0, 0, 1], s), left: add([-ahead[0] * s, -ahead[1] * s, 0], [0, 0, 1], c) };
  };
  const [pelvis, chest] = [turn(roll), turn(roll + twist)];
  const neck = add(hip, up, NECK);
  const sides = ([1, -1] as const).map((side, index) => {
    const shoulder = add(neck, chest.left, SHOULDER * side);
    const socket = add(hip, pelvis.left, HIP * side);
    const arm = bend(shoulder, hands[index]!, ARM, flip(elbow, side));
    const leg = bend(socket, feet[index]!, LEG, flip(knee, side));
    // Ohne Vorgabe zeigt die Fußspitze nach vorn und berührt den Boden, wenn sie ihn erreicht.
    const drop = Math.min(leg.end[1] - 3, 15);
    const tip = add(leg.end, toe ? unit(flip(toe, side)) : leg.end[1] < 26 ? [Math.sqrt(289 - drop * drop) / 17, -drop / 17, 0] : unit([0.6, -0.8, 0]), 17);
    return { shoulder, socket, arm, leg, tip };
  });
  return { hip, neck, up, pelvis, chest, sides, head: add(add(neck, up, 21), chest.front, 2) };
}

const same = (a: Vec, b: Vec) => Math.hypot(...add(a, b, -1)) < 3;
/** Eine freie Hand schwingt im Bogen um die Schulter, eine aufgestützte bleibt, wo sie ist. */
function swing(a: Vec, b: Vec, fromA: Vec, fromB: Vec, from: Vec, t: number): Vec {
  if (same(a, b) || (a[1] < 15 && b[1] < 15)) return mix(a, b, t);
  const [u, v] = [add(a, fromA, -1), add(b, fromB, -1)];
  const [su, sv] = [Math.hypot(...u), Math.hypot(...v)];
  const way = add(unit(u), unit(v), 1);
  if (Math.hypot(...way) < 0.3) return mix(a, b, t);
  const direction = unit(mix(unit(u), unit(v), t));
  const place = add(from, direction, su + (sv - su) * t);
  // Der Bogen führt nie durch den Boden.
  const low = Math.min(a[1], b[1]);
  return low < 40 ? [place[0], Math.max(place[1], low), place[2]] : place;
}

const between = (a = 0, b = 0, t: number) => a + (b - a) * t;
export function blend(a: Pose, b: Pose, t: number): Pose {
  const pole = (x: Vec | undefined, y: Vec | undefined, base: Vec) => (x || y ? mix(x ?? base, y ?? base, t) : undefined);
  const pose: Pose = {
    ...a, hip: mix(a.hip, b.hip, t), lean: between(a.lean, b.lean, t), roll: between(a.roll, b.roll, t), twist: between(a.twist, b.twist, t),
    elbow: pole(a.elbow, b.elbow, [-1, -0.3, 0.35]), knee: pole(a.knee, b.knee, [1, 0, 0.12]), toe: a.toe && b.toe ? mix(a.toe, b.toe, t) : t < 0.5 ? a.toe : b.toe,
  };
  const [ja, jb, now] = [solve(a), solve(b), solve(pose)];
  pose.hands = [0, 1].map((i) => swing(a.hands[i]!, b.hands[i]!, ja.sides[i]!.shoulder, jb.sides[i]!.shoulder, now.sides[i]!.shoulder, t)) as [Vec, Vec];
  pose.feet = [0, 1].map((i) => swing(a.feet[i]!, b.feet[i]!, ja.sides[i]!.socket, jb.sides[i]!.socket, now.sides[i]!.socket, t)) as [Vec, Vec];
  return pose;
}

/** Die Stellung nach so vielen Sekunden. */
export function poseAt({ poses, pace, flow }: Move, seconds: number): Pose {
  const place = (seconds / pace) % poses.length;
  const index = Math.floor(place);
  // Kurz halten, dann weich in die nächste Stellung.
  const t = flow ? place - index : Math.min((place - index) / 0.86, 1);
  return blend(poses[index]!, poses[(index + 1) % poses.length]!, flow ? t : t * t * (3 - 2 * t));
}

export type Part = { a: Vec; b: Vec; ra: number; rb: number; muscle?: Muscle };
/** Alle Körperteile als Spindeln. */
export function partsOf({ hip, neck, up, pelvis, chest, sides, head }: Joints): Part[] {
  const at = (base: Vec, height: number, front: Vec, ahead: number, left: Vec, aside: number) => add(add(add(base, up, height), front, ahead), left, aside);
  const parts: Part[] = [
    { a: add(head, up, -4), b: add(head, up, 5), ra: 8.5, rb: 9.5 },
    { a: add(neck, up, 0), b: add(neck, up, 13), ra: 6.5, rb: 5.5 },
    { a: add(hip, up, 2), b: add(neck, up, -12), ra: 12, rb: 13 },
    { a: at(hip, 6, pelvis.front, 5, pelvis.left, 0), b: at(neck, -19, chest.front, 6.5, chest.left, 0), ra: 7.5, rb: 8.5, muscle: "abs" },
  ];
  sides.forEach(({ shoulder, socket, arm, leg, tip }, index) => {
    const s = index ? -1 : 1;
    const thigh = unit(add(leg.joint, socket, -1));
    const kneeOut = unit(add(leg.out, thigh, -dot(leg.out, thigh)));
    const shin = unit(add(leg.end, leg.joint, -1));
    const shinOut = unit(add(leg.out, shin, -dot(leg.out, shin)));
    const upper = unit(add(arm.joint, shoulder, -1));
    const elbowOut = unit(add(arm.out, upper, -dot(arm.out, upper)));
    // Aufgestützt liegt die Hand flach auf dem Boden.
    const reach = unit(add(arm.end, arm.joint, -1));
    const fingers: Vec = arm.end[1] < 10 ? [arm.end[0] + 6, 2, arm.end[2]] : add(arm.end, reach, 6);
    parts.push(
      { a: at(neck, -7, chest.front, 7, chest.left, 4 * s), b: at(neck, -4, chest.front, 5, chest.left, 14 * s), ra: 8, rb: 6, muscle: "chest" },
      { a: at(neck, 6, chest.front, -2, chest.left, 3 * s), b: at(neck, 1, chest.front, -2, chest.left, 14 * s), ra: 4.5, rb: 4.5, muscle: "traps" },
      { a: at(neck, -9, chest.front, -5, chest.left, 11 * s), b: at(hip, 16, pelvis.front, -5, pelvis.left, 5 * s), ra: 8, rb: 5, muscle: "lats" },
      { a: at(hip, 6, pelvis.front, -6, pelvis.left, 4 * s), b: at(hip, 22, pelvis.front, -6, pelvis.left, 4 * s), ra: 5, rb: 4, muscle: "lowerBack" },
      { a: at(hip, 6, pelvis.front, 1, pelvis.left, 9 * s), b: at(neck, -21, chest.front, 2, chest.left, 10 * s), ra: 5.5, rb: 5, muscle: "obliques" },
      { a: at(hip, -1, pelvis.front, -5, pelvis.left, 7 * s), b: add(add(socket, thigh, 7), kneeOut, -5), ra: 9.5, rb: 9, muscle: "glutes" },
      { a: add(shoulder, chest.front, 2.5), b: add(add(shoulder, upper, 10), chest.front, 1.5), ra: 7.5, rb: 5.5, muscle: "shoulders" },
      { a: add(shoulder, chest.front, -3.5), b: add(add(shoulder, upper, 9), chest.front, -2), ra: 6.5, rb: 5, muscle: "rearShoulders" },
      { a: add(shoulder, upper, 5), b: arm.joint, ra: 5, rb: 4.3 },
      { a: add(add(shoulder, upper, 7), elbowOut, -2.6), b: add(add(arm.joint, upper, -3), elbowOut, -1.6), ra: 4.6, rb: 3.6, muscle: "biceps" },
      { a: add(add(shoulder, upper, 6), elbowOut, 2.6), b: add(add(arm.joint, upper, -3), elbowOut, 1.4), ra: 4.8, rb: 3.6, muscle: "triceps" },
      { a: arm.joint, b: arm.end, ra: 4.8, rb: 3, muscle: "forearms" },
      { a: arm.end, b: fingers, ra: 3.6, rb: 3 },
      { a: socket, b: leg.joint, ra: 8, rb: 5.6 },
      { a: add(add(socket, thigh, 6), kneeOut, 4), b: add(add(leg.joint, thigh, -4), kneeOut, 1.6), ra: 7.6, rb: 5.6, muscle: "quads" },
      { a: add(add(socket, thigh, 9), kneeOut, -4), b: add(add(leg.joint, thigh, -3), kneeOut, -2), ra: 6.8, rb: 4.6, muscle: "hamstrings" },
      { a: add(add(socket, thigh, 6), pelvis.left, -4.5 * s), b: add(add(leg.joint, thigh, -14), pelvis.left, -3 * s), ra: 5.6, rb: 3.8, muscle: "adductors" },
      { a: leg.joint, b: leg.end, ra: 5.4, rb: 3.4 },
      { a: add(add(leg.joint, shin, 4), shinOut, -2.6), b: add(add(leg.joint, shin, 28), shinOut, -1.2), ra: 5.2, rb: 3.2, muscle: "calves" },
      { a: add(leg.end, unit(add(leg.end, tip, -1)), 3), b: tip, ra: 3.8, rb: 2.8 },
    );
  });
  return parts;
}
