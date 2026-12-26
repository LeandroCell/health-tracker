import { type Move, type Vec, moves } from "./bewegungen";
import type { Load } from "./muskeln";
import { partsOf, poseAt, solve } from "./skelett";

const RAD = Math.PI / 180;
type Color = [number, number, number];
const blend = (a: Color, b: Color, t: number) => a.map((value, i) => Math.round(value + (b[i]! - value) * t)) as Color;
const css = ([r, g, b]: Color, alpha = 1) => `rgb(${r} ${g} ${b} / ${alpha})`;
/** Dieselbe Glut wie bei der großen Figur: Dunkelrot, Orange, Hellgelb. */
const ember = (heat: number): Color => (heat < 0.6 ? blend([112, 20, 34], [255, 84, 30], heat / 0.6) : blend([255, 84, 30], [255, 190, 96], (heat - 0.6) / 0.4));

/** Blick auf die Figur. Größer in der Tiefe heißt näher dran. */
function camera(yaw: number, down = 9) {
  const [c, s, tilt, level] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD), Math.sin(down * RAD), Math.cos(down * RAD)];
  return ([x, y, z]: Vec): Vec => {
    const depth = z * c + x * s;
    return [x * c - z * s, y * level - depth * tilt, depth * level + y * tilt];
  };
}

export const roundLength = ({ poses, pace }: Move) => poses.length * pace;
const SWAY = 7;

/** Der Ausschnitt, in den die ganze Bewegung passt. Einmal vorher berechnet, damit das Bild nicht pumpt. */
function frameOf(move: Move) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const sway of [-SWAY, SWAY]) {
    const see = camera(move.view + sway, move.tilt);
    for (let step = 0; step < 32; step++) for (const { a, b, ra, rb } of partsOf(solve(poseAt(move, (roundLength(move) * step) / 32)))) for (const [end, r] of [[a, ra], [b, rb]] as const) {
      const [x, y] = see(end);
      [box[0], box[1], box[2], box[3]] = [Math.min(box[0]!, x - r), Math.min(box[1]!, y - r), Math.max(box[2]!, x + r), Math.max(box[3]!, y + r)];
    }
  }
  return box as [number, number, number, number];
}
const frames = new Map<string, ReturnType<typeof frameOf>>();

/** Zeichnet die Übung zum Zeitpunkt `seconds` in Pixeln der Fläche. */
export function drawMove(pen: CanvasRenderingContext2D, key: string, load: Load, seconds: number) {
  const move = moves[key]!;
  const { width, height } = pen.canvas;
  if (!frames.has(key)) frames.set(key, frameOf(move));
  const [left, bottom, right, top] = frames.get(key)!;
  // Kleine Übungen werden nicht riesig: 150 cm sind immer zu sehen.
  const scale = Math.min((width * 0.88) / Math.max(right - left, 120), (height * 0.86) / Math.max(top - bottom, 105));
  const see = camera(move.view + SWAY * Math.sin(seconds * 0.45), move.tilt);
  const put = (point: Vec): Vec => {
    const [x, y, depth] = see(point);
    return [width / 2 + (x - (left + right) / 2) * scale, height * 0.93 - (y - bottom) * scale, depth];
  };
  pen.clearRect(0, 0, width, height);

  const joints = solve(poseAt(move, seconds));
  const parts = partsOf(joints);
  // Licht und Schatten auf dem Boden
  const [fx, fy] = put([(joints.hip[0] + joints.neck[0]) / 2, 0, joints.hip[2]]);
  pen.save();
  pen.translate(fx, fy);
  pen.scale(1, Math.sin((move.tilt ?? 11) * RAD));
  const pool = pen.createRadialGradient(0, 0, 0, 0, 0, 125 * scale);
  pool.addColorStop(0, "rgb(120 92 160 / 0.42)");
  pool.addColorStop(1, "rgb(120 92 160 / 0)");
  pen.fillStyle = pool;
  pen.fillRect(-125 * scale, -125 * scale, 250 * scale, 250 * scale);
  pen.restore();

  const shapes = parts.map(({ a, b, ra, rb, muscle }) => {
    const [from, to] = [put(a), put(b)];
    return { from, to, ra: ra * scale, rb: rb * scale, heat: (muscle && load[muscle]) || 0, plain: !muscle, metal: false, depth: (from[2] + to[2]) / 2 };
  });
  const steel = (a: Vec, b: Vec, r: number, depth?: number) => {
    const [from, to] = [put(a), put(b)];
    shapes.push({ from, to, ra: r * scale, rb: r * scale, heat: 0, plain: true, metal: true, depth: depth ?? (from[2] + to[2]) / 2 });
  };
  if (move.prop) {
    const [x1, y1, x2, y2, r] = move.prop;
    if (x1 === x2 && y1 === y2) steel([x1, y1, -45], [x2, y2, 45], r / 2);
    else for (const z of [-9, 0, 9]) steel([x1, y1, z], [x2, y2, z], r, -60);
  }
  if (move.weight) for (const { arm: { end } } of joints.sides) {
    steel([end[0] - 9, end[1] - 2, end[2]], [end[0] + 9, end[1] - 2, end[2]], 2);
    for (const side of [-10, 10]) steel([end[0] + side - 2, end[1] - 2, end[2]], [end[0] + side + 2, end[1] - 2, end[2]], 6.5);
  }
  shapes.sort((one, two) => one.depth - two.depth);

  for (const { from, to, ra, rb, heat, plain, metal, depth } of shapes) {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);
    const open = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / Math.max(length, Math.abs(ra - rb) + 0.01))));
    const r = Math.max(ra, rb);
    // Das Licht kommt von links oben, quer zur Spindel gemessen.
    const side = -Math.sin(angle) * -0.45 + Math.cos(angle) * -0.9 > 0 ? 1 : -1;
    const [nx, ny] = [-Math.sin(angle) * r * side, Math.cos(angle) * r * side];
    const far = Math.max(0.55, Math.min(1, 0.86 + depth / 260));
    const base: Color = heat ? ember(heat) : metal ? [128, 134, 156] : plain ? [58, 50, 82] : [76, 66, 104];
    const shade = (color: Color, light: number) => css(color.map((value) => Math.min(255, Math.round(value * light * far))) as Color);
    const fill = pen.createLinearGradient(from[0] + nx, from[1] + ny, from[0] - nx, from[1] - ny);
    fill.addColorStop(0, shade(base, heat ? 0.95 : 1.15));
    fill.addColorStop(0.3, heat ? shade(blend(base, [255, 226, 170], 0.45 * heat), 1.1) : shade(base, 1.6));
    fill.addColorStop(0.65, shade(base, 0.8));
    fill.addColorStop(1, shade(base, heat ? 0.5 : 0.36));
    pen.beginPath();
    pen.arc(from[0], from[1], ra, angle + open, angle - open + 2 * Math.PI);
    pen.arc(to[0], to[1], rb, angle - open, angle + open);
    pen.closePath();
    pen.shadowBlur = heat ? 26 * heat * scale : 0;
    pen.shadowColor = heat ? css(ember(heat), 0.75 * heat) : "transparent";
    pen.fillStyle = fill;
    pen.fill();
    pen.shadowBlur = 0;
    pen.lineWidth = 0.7 * scale;
    pen.strokeStyle = "rgb(12 9 20 / 0.55)";
    pen.stroke();
  }
}
