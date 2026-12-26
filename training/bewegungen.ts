/**
 * Wie die Figur Übungen vormacht, für die es kein freies Video gibt.
 * Zentimeter, x zeigt nach vorn, y nach oben, z zur linken Seite der Person. Hände und Füße stehen fest im Raum, Knie und Ellenbogen folgen daraus.
 */
export type Vec = [number, number, number];
export type Pose = {
  hip: Vec;
  /** Neigung des Rumpfs in Grad: 0 aufrecht, 90 Bauchlage, -90 Rückenlage. */
  lean: number;
  /** Rolle um die eigene Längsachse und Drehung der Schultern gegen das Becken, in Grad. */
  roll?: number; twist?: number;
  hands: [Vec, Vec]; feet: [Vec, Vec];
  /** Wohin Ellenbogen und Knie zeigen. z zählt nach außen. */
  elbow?: Vec; knee?: Vec;
  /** Wohin die Fußspitzen zeigen. Sonst nach vorn auf den Boden. */
  toe?: Vec;
};
export type Move = {
  poses: Pose[];
  /** Blickwinkel in Grad: 0 von der Seite, 90 von vorn. */
  view: number;
  /** Blick von oben in Grad, sonst 9. */
  tilt?: number;
  /** Sekunden für einen Weg. */
  pace: number;
  /** Gleichmäßig durch alle Stellungen, ohne anzuhalten. */
  flow?: true;
  weight?: true;
  /** Bank, Stange oder Polster als Strecke mit Dicke. */
  prop?: [number, number, number, number, number];
};

const both = ([x, y, z]: Vec): [Vec, Vec] => [[x, y, z], [x, y, -z]];
type More = Partial<Omit<Pose, "hip" | "lean">> & { z?: number };
/** Beide Seiten gleich: Füße `f` und Hände `h` mit Abstand z von der Mitte. */
const p = (x: number, y: number, lean: number, f: Vec, h: Vec, { z = 0, ...more }: More = {}): Pose => ({ hip: [x, y, z], lean, feet: both(f), hands: both(h), ...more });
/** Dieselbe Stellung mit vertauschten Seiten. */
const swapped = (pose: Pose): Pose => {
  const other = ([a, b]: [Vec, Vec]): [Vec, Vec] => [[b[0], b[1], -b[2]], [a[0], a[1], -a[2]]];
  return { ...pose, hip: [pose.hip[0], pose.hip[1], -pose.hip[2]], hands: other(pose.hands), feet: other(pose.feet), twist: pose.twist && -pose.twist };
};
const RAD = Math.PI / 180;
const OUT: Vec = [-0.7, 0, 0.8], BACK: Vec = [-1, 0.1, 0.1], WIDE: Vec = [-0.4, -0.1, 1];
/** Gerader Körper von den Zehen bis zu den Schultern, die auf Höhe `y` sind. */
const plank = (y: number, h: Vec, more: More = {}, x = -130): Pose => {
  const angle = Math.asin((y - 14) / 136);
  return p(x + 88 * Math.cos(angle), 14 + 88 * Math.sin(angle), 90 - angle / RAD, [x, 14, 9], h, { elbow: OUT, knee: [0, -1, 0], ...more });
};
/** Dasselbe von den Knien aus. */
const kneeling = (y: number, h: Vec): Pose => {
  const angle = Math.asin((y - 8) / 92);
  return p(-88 + 44 * Math.cos(angle), 8 + 44 * Math.sin(angle), 90 - angle / RAD, [-124, 32, 8], h, { elbow: OUT, knee: [0, -1, 0], toe: [-0.6, 1, 0] });
};

const HANDS_DOWN: Vec = [4, 89, 25];
const HIPS: Vec = [6, 100, 21];
const stand = p(0, 95, 0, [0, 8, 11], HANDS_DOWN);
const standHips = p(0, 95, 0, [0, 8, 11], HIPS, { elbow: WIDE });
const squat = p(-22, 48, 36, [0, 8, 17], [54, 98, 17], { knee: [1, 0, 0.45] });
const jump = p(0, 122, 4, [-4, 36, 11], [-14, 118, 28], { toe: [0.5, -1, 0] });
const lunge: Pose = { hip: [-25, 53, 0], lean: 4, feet: [[0, 8, 10], [-78, 17, -10]], hands: both([-18, 60, 21]), elbow: WIDE, knee: [1, -0.6, 0] };
const lungeJump: Pose = { ...lunge, hip: [-22, 108, 0], feet: both([-22, 24, 10]), hands: both([-6, 112, 24]), toe: [0.5, -1, 0] };
const top = plank(54, [0, 3, 22]);
const pike = p(-45, 83, 128, [-100, 14, 11], [10, 3, 22], { elbow: OUT });
const supineArms: Vec = [6, 5, 32];
const bent: Vec = [40, 8, 10];
const UP: Vec = [0.3, 1, 0];
const bridge = p(-9, 40, -126, bent, supineArms, { knee: UP });
const prone = p(0, 12, 80, [-86, 16, 10], [98, 32, 18], { toe: [-1, 0, 0], knee: [0, -1, 0] });
const beetle = p(0, 12, -90, [44, 58, 10], [-46, 66, 17], { knee: UP, toe: UP });
const sit = (lean: number, feet: [Vec, Vec], h: Vec, more: More = {}): Pose => ({ ...p(0, 12, lean, bent, h, { knee: UP, ...more }), feet });
const pedal = (angle: number): [Vec, Vec] => [0, 180].map((shift, side) => [28 + 17 * Math.cos((angle + shift) * RAD), 40 + 17 * Math.sin((angle + shift) * RAD), side ? -9 : 9]) as [Vec, Vec];
const ride = (angle: number): Pose => ({ ...p(0, 98, 35, bent, [66, 112, 18]), feet: pedal(angle) });
const crawl = (step: number, lift: number): Pose => ({
  hip: [-48, 46, 0], lean: 89, knee: [0.4, -1, 0], elbow: BACK,
  hands: [[step, 3 + (lift > 0 ? 9 : 0), 20], [-step, 3 + (lift < 0 ? 9 : 0), -20]], feet: [[-84 - step, 14 + (lift < 0 ? 8 : 0), 10], [-84 + step, 14 + (lift > 0 ? 8 : 0), -10]],
});
const walk = (step: number, lift: number): Pose => ({ hip: [0, 92 + Math.abs(lift), 0], lean: 3, feet: [[step, 8 + (lift > 0 ? 10 : 0), 9], [-step, 8 + (lift < 0 ? 10 : 0), -9]], hands: both([3, 87, 27]) });
const kneeUp: Pose = { hip: [0, 97, 0], lean: 3, feet: [[0, 10, 10], [34, 52, -10]], hands: [[30, 118, 20], [-20, 108, -24]], elbow: BACK };
const climb: Pose = { ...top, feet: [[-130, 14, 9], [-62, 24, -9]], knee: [1, -0.7, 0] };
const twistSit: Pose = { ...sit(-32, both([54, 20, 9]), [0, 0, 0]), hands: [[20, 34, 30], [18, 32, 20]], twist: 34 };
const bike: Pose = { hip: [0, 12, 0], lean: -66, twist: -26, feet: [[86, 26, 9], [34, 46, -9]], hands: both([-62, 40, 15]), elbow: [0.2, 0.2, 1], knee: UP, toe: [1, 0.2, 0] };
const kneelTall = (x: number, y: number): Pose => ({ hip: [x, y, 0], lean: -4, feet: [[42, 8, 10], [-55, 11, -10]], hands: both([x + 8, y + 8, 20]), elbow: WIDE, knee: [1, -0.8, 0] });

export const moves: Record<string, Move> = {
  "liegestuetze": { view: 28, pace: 1.3, poses: [top, plank(21, [0, 3, 26])] },
  "knie-liegestuetze": { view: 28, pace: 1.3, poses: [kneeling(54, [0, 3, 22]), kneeling(22, [0, 3, 26])] },
  "breite-liegestuetze": { view: 38, tilt: 18, pace: 1.4, poses: [plank(47, [0, 3, 46]), plank(20, [0, 3, 46])] },
  "archer-liegestuetze": { view: 55, tilt: 24, pace: 1.3, poses: [plank(44, [0, 3, 50]), plank(24, [0, 3, 50], { z: 22 }), plank(44, [0, 3, 50]), plank(24, [0, 3, 50], { z: -22 })] },
  "enge-liegestuetze": { view: 28, pace: 1.3, poses: [plank(53, [-4, 3, 13], { elbow: BACK }), plank(22, [-4, 3, 13], { elbow: BACK })] },
  "diamant-liegestuetze": { view: 38, pace: 1.4, poses: [plank(52, [-2, 3, 5]), plank(23, [-2, 3, 5])] },
  "pike-liegestuetze": { view: 25, pace: 1.3, poses: [pike, p(-38, 80, 142, [-100, 14, 11], [10, 3, 22], { elbow: OUT })] },
  "hindu-liegestuetze": { view: 22, pace: 1.1, poses: [pike, p(-16, 20, 88, [-100, 14, 11], [10, 3, 22], { elbow: OUT, knee: [0, -1, 0] }), p(-13, 17, 28, [-100, 14, 11], [10, 3, 22], { elbow: BACK, knee: [0, -1, 0] })] },
  "schultertippen": { view: 42, pace: 0.7, poses: [top, { ...top, hands: [[0, 3, 22], [12, 46, 14]] }, top, { ...top, hands: [[12, 46, -14], [0, 3, -22]] }] },
  "trizeps-boden": { view: 25, pace: 1.3, poses: [plank(31, [30, 4, 15], { elbow: [-0.5, -1, 0] }), plank(50, [28, 3, 15], { elbow: [-0.5, -1, 0] })] },
  "unterarmstuetz": { view: 25, pace: 2, poses: [plank(32, [30, 4, 14], { elbow: [-0.5, -1, 0] }), plank(33.5, [30, 4, 14], { elbow: [-0.5, -1, 0] })] },
  "seitstuetz": { view: 12, pace: 2, poses: [36, 38].map((y) => ({ hip: [-45, y, 0] as Vec, lean: 74, roll: 90, feet: [[-128, 17, 0], [-130, 8, 0]] as [Vec, Vec], hands: [[-34, y + 24, 8], [4, 5, 25]] as [Vec, Vec], elbow: [0.2, 0, -1] as Vec, knee: [0, 0, 1] as Vec, toe: [0.1, 0, 1] as Vec })) },
  "bergsteiger": { view: 22, pace: 0.42, poses: [climb, swapped(climb)] },
  "baerengang": { view: 30, pace: 0.45, flow: true, poses: [crawl(11, 0), crawl(0, -1), crawl(-11, 0), crawl(0, 1)] },
  "burpees": { view: 28, pace: 0.6, poses: [stand, p(-24, 36, 62, [0, 14, 15], [30, 4, 20], { knee: [1, 0, 0.5] }), plank(54, [30, 3, 22], {}, -100), plank(22, [30, 3, 24], {}, -100), plank(54, [30, 3, 22], {}, -100), p(-24, 36, 62, [0, 14, 15], [30, 4, 20], { knee: [1, 0, 0.5] }), p(0, 120, 0, [0, 34, 11], [6, 218, 20], { toe: [0.5, -1, 0], elbow: WIDE })] },
  "superman": { view: 24, pace: 1.4, poses: [p(0, 12, 90, [-87, 12, 10], [102, 8, 18], { toe: [-1, 0, 0], knee: [0, -1, 0] }), p(0, 12, 70, [-82, 36, 10], [94, 46, 18], { toe: [-1, 0.2, 0], knee: [0, -1, 0] })] },
  "superman-zug": { view: 35, tilt: 38, pace: 1.2, poses: [prone, { ...prone, hands: both([40, 25, 41]), elbow: [-1, 0.4, 0.6] }] },
  "schneeengel": { view: 42, tilt: 44, pace: 1, flow: true, poses: [prone, { ...prone, hands: both([47, 24, 73]) }, { ...prone, hands: both([-4, 20, 32]) }, { ...prone, hands: both([47, 24, 73]) }] },
  "ytw": { view: 48, tilt: 44, pace: 1.1, poses: [{ ...prone, hands: both([88, 34, 52]) }, { ...prone, hands: both([47, 32, 73]) }, { ...prone, hands: both([62, 32, 50]), elbow: [-1, 0, 0.2] }] },
  "ellenbogenrudern": { view: 25, pace: 1.3, poses: [p(0, 12, -90, bent, [-26, 38, 27], { knee: UP, elbow: [0.2, -1, 0.3] }), p(0, 12, -76, bent, [-24, 40, 30], { knee: UP, elbow: [0.2, -1, 0.3] })] },
  "umgekehrter-stuetz": { view: 25, pace: 1.6, poses: [p(31, 14, -42, [118, 9, 9], [-8, 3, 22], { elbow: BACK, knee: UP, toe: [0.5, 1, 0] }), p(34, 36, -73, [118, 9, 9], [-8, 3, 22], { elbow: BACK, knee: UP, toe: [0.7, 0.6, 0] })] },
  "bein-curls": { view: 35, pace: 1.3, poses: [{ ...sit(-6, [[42, 8, 10], [66, 10, -10]], [0, 0, 0]), hands: [[20, 14, 26], [22, 26, -11]], elbow: BACK }, { ...sit(-10, [[42, 8, 10], [54, 34, -10]], [0, 0, 0]), hands: [[20, 14, 26], [12, 34, -11]], elbow: BACK }] },
  "fingerstuetz": { view: 28, pace: 0.9, poses: [3, 9].map((y) => p(-46, 52 + (y - 3) / 3, 89, [-88, 10, 9], [0, y, 20], { knee: [1, -1, 0], elbow: BACK, toe: [-1, -0.1, 0] })) },
  "crunch": { view: 25, pace: 1.1, poses: [p(0, 12, -89, bent, [-66, 18, 14], { knee: UP, elbow: [0.1, 0.3, 1] }), p(0, 12, -62, bent, [-56, 46, 14], { knee: UP, elbow: [0.3, 0.2, 1] })] },
  "fahrrad-crunch": { view: 25, pace: 0.7, poses: [bike, swapped(bike)] },
  "beinheben-liegend": { view: 25, pace: 1.6, poses: [p(0, 12, -90, [87, 17, 8], supineArms, { knee: UP, toe: [1, 0.5, 0] }), p(0, 12, -90, [12, 98, 8], supineArms, { knee: UP, toe: UP })] },
  "klappmesser": { view: 22, pace: 1.1, poses: [p(0, 12, -89, [86, 16, 8], [-101, 18, 16], { knee: UP, toe: [1, 0.3, 0] }), p(0, 12, -38, [54, 80, 8], [22, 78, 13], { knee: UP, toe: [0.6, 1, 0] })] },
  "hohlhalte": { view: 22, pace: 1.8, poses: [p(0, 12, -72, [84, 32, 8], [-96, 48, 15], { knee: UP, toe: [1, 0.2, 0] }), p(0, 12, -70, [83, 36, 8], [-95, 51, 15], { knee: UP, toe: [1, 0.2, 0] })] },
  "kaefer": { view: 25, pace: 1.1, poses: [0, 1].flatMap((side) => { const reach: Pose = { ...beetle, feet: [[44, 58, 10], [84, 24, -10]], hands: [[-98, 26, 17], [-46, 66, -17]] }; return [beetle, side ? swapped(reach) : reach]; }) },
  "russian-twist": { view: 50, pace: 0.8, poses: [twistSit, swapped(twistSit)] },
  "luftkniebeuge": { view: 32, pace: 1.5, poses: [stand, squat] },
  "sprungkniebeuge": { view: 32, pace: 0.65, poses: [squat, jump] },
  "tiefe-halten": { view: 32, pace: 2, poses: [squat, { ...squat, hip: [-22, 50, 0] }] },
  "ausfallschritt-zurueck": { view: 25, pace: 1.1, poses: [standHips, lunge, standHips, swapped(lunge)] },
  "sprung-ausfallschritt": { view: 25, pace: 0.5, poses: [lunge, lungeJump, swapped(lunge), lungeJump] },
  "kosakenhocke": { view: 78, pace: 1.3, poses: [0, 1].flatMap((side) => { const low: Pose = { hip: [-14, 40, 34], lean: 34, feet: [[0, 8, 56], [0, 8, -52]], hands: [[42, 78, 44], [42, 78, 24]], knee: [1, 0, 0.6] }; return [p(0, 84, 4, [0, 8, 54], [30, 112, 10], { knee: [1, 0, 0.3] }), side ? swapped(low) : low]; }) },
  "sumo-kniebeuge": { view: 70, pace: 1.4, poses: [p(0, 88, 3, [0, 8, 42], [30, 118, 7], { knee: [0.7, 0, 1], elbow: WIDE }), p(-8, 48, 14, [0, 8, 42], [40, 84, 7], { knee: [0.7, 0, 1], elbow: WIDE })] },
  "glute-bridge": { view: 25, pace: 1.3, poses: [p(0, 12, -90, bent, supineArms, { knee: UP }), bridge] },
  "glute-bridge-einbeinig": { view: 25, pace: 1.3, poses: [{ ...p(0, 12, -90, bent, supineArms, { knee: UP }), feet: [[40, 8, 10], [68, 64, -10]] }, { ...bridge, feet: [[40, 8, 10], [58, 92, -10]] }] },
  "brueckengang": { view: 25, pace: 0.7, poses: [bridge, { ...bridge, hip: [-8, 36, 0], lean: -121, feet: [[62, 8, 10], [40, 8, -10]] }, { ...bridge, hip: [-7, 32, 0], lean: -115, feet: both([62, 8, 10]) }, { ...bridge, hip: [-8, 36, 0], lean: -121, feet: [[40, 8, 10], [62, 8, -10]] }] },
  "standwaage": { view: 18, pace: 1.6, poses: [stand, { hip: [-4, 93, 0], lean: 82, feet: [[0, 8, 8], [-91, 96, -9]], hands: both([46, 48, 19]), toe: undefined, knee: [1, -0.5, 0] }] },
  "wadenheben-frei": { view: 25, pace: 1, poses: [standHips, p(2, 106, 0, [0, 19, 11], [8, 111, 21], { elbow: WIDE })] },
  "wadenheben-einbeinig": { view: 25, pace: 1, poses: [{ ...standHips, feet: [[0, 8, 6], [-32, 48, -11]] }, { ...p(2, 106, 0, [0, 19, 6], [8, 111, 21], { elbow: WIDE }), feet: [[0, 19, 6], [-30, 59, -11]] }] },
  "hampelmann": { view: 80, pace: 0.24, flow: true, poses: [p(0, 95, 0, [0, 8, 8], [2, 89, 28]), p(0, 100, 0, [0, 16, 26], [2, 150, 74]), p(0, 90, 0, [0, 8, 42], [2, 191, 26], { elbow: WIDE }), p(0, 100, 0, [0, 16, 26], [2, 150, 74])] },
  "knieheben": { view: 25, pace: 0.4, poses: [kneeUp, swapped(kneeUp)] },
  "armkreisen": { view: 35, pace: 0.5, flow: true, poses: [[54, 142], [2, 196], [-50, 146], [2, 89]].map(([x, y]) => p(0, 95, 0, [0, 8, 11], [x!, y!, 30])) },
  "hueftkreisen": { view: 58, pace: 0.6, flow: true, poses: [[36, 58, -9], [22, 58, -48], [-18, 44, -30], [4, 40, -11]].map((foot) => ({ ...standHips, feet: [[0, 8, 6], foot as Vec], knee: [1, 0.2, 0.5] })) },
  "raupe": { view: 20, pace: 0.9, poses: [stand, p(-14, 92, 142, [0, 9, 10], [26, 5, 18]), p(26, 90, 126, [0, 13, 10], [80, 4, 20]), plank(54, [130, 3, 22], {}, 0), p(26, 90, 126, [0, 13, 10], [80, 4, 20]), p(-14, 92, 142, [0, 9, 10], [26, 5, 18])] },
  "dehnen-brust": { view: -150, pace: 2, poses: [p(0, 95, 0, [0, 8, 11], [-22, 96, 5], { elbow: [-0.4, 0, 1] }), p(0, 95, -5, [0, 8, 11], [-37, 105, 5], { elbow: [-0.4, 0, 1] })] },
  "dehnen-ruecken": { view: 25, pace: 2, poses: [p(-38, 32, 103, [-52, 9, 9], [58, 6, 17], { knee: [1, 0.9, 0.3], toe: [-1, -0.1, 0] }), p(-40, 31, 106, [-52, 9, 9], [58, 6, 17], { knee: [1, 0.9, 0.3], toe: [-1, -0.1, 0] })] },
  "dehnen-huefte": { view: 22, pace: 2, poses: [kneelTall(-4, 49), kneelTall(12, 45)] },
  "dehnen-hinten": { view: 28, pace: 2, poses: [8, 44].map((lean) => ({ ...sit(lean, [[87, 13, 10], [40, 9, 2]], lean > 20 ? [74, 24, 9] : [44, 26, 13]), knee: [0.4, 0.2, 1] as Vec, toe: [0.1, 1, 0] as Vec })) },
  "dehnen-innen": { view: 62, pace: 2, poses: [4, 20].map((lean) => sit(lean, both([32, 9, 4]), [30, 13, 5], { knee: [0.2, 0.15, 1], toe: [0.8, 0, -0.4] })) },
  // Mit Geräten, für die es kein freies Video gibt
  "goblet-squat": { view: 32, pace: 1.5, weight: true, poses: [p(0, 95, 0, [0, 8, 17], [22, 126, 6]), p(-20, 46, 24, [0, 8, 17], [24, 78, 6], { knee: [1, 0, 0.45] })] },
  "farmers-walk": { view: 32, pace: 0.4, flow: true, weight: true, poses: [walk(26, 0), walk(0, -1), walk(-26, 0), walk(0, 1)] },
  "handgelenkcurls": { view: 30, pace: 0.9, weight: true, prop: [-22, 34, 22, 34, 7], poses: [p(0, 47, 34, bent, [50, 53, 14]), p(0, 47, 34, bent, [46, 64, 14])] },
  "beinheben-haengend": { view: 25, pace: 1.4, prop: [0, 207, 0, 207, 5], poses: [p(0, 104, 0, [2, 17, 8], [0, 206, 22], { elbow: OUT, toe: [0.5, -1, 0] }), p(4, 106, -10, [84, 126, 8], [0, 206, 22], { elbow: OUT, toe: [1, 0.4, 0] })] },
  "kabelcrunch": { view: 25, pace: 1.3, poses: [p(0, 52, 12, [-44, 10, 9], [26, 116, 9], { knee: [1, -1, 0], toe: [-1, -0.1, 0], elbow: [0.5, -1, 0.4] }), p(-4, 50, 84, [-44, 10, 9], [66, 42, 9], { knee: [1, -1, 0], toe: [-1, -0.1, 0], elbow: [-0.4, -1, 0.4] })] },
  "seitheben-kabel": { view: 75, pace: 1.3, weight: true, poses: [{ ...stand, hands: [[8, 100, 21], [6, 90, -20]] }, { ...stand, hands: [[8, 100, 21], [4, 145, -73]] }] },
  "rueckenstrecker": { view: 18, pace: 1.5, prop: [8, 66, -8, 56, 9], poses: [p(0, 82, 138, [-60, 18, 9], [16, 42, 5], { elbow: WIDE }), p(0, 82, 46, [-60, 18, 9], [36, 98, 5], { elbow: WIDE })] },
  "beinstrecker": { view: 22, pace: 1.3, prop: [-22, 41, 26, 41, 8], poses: [p(0, 56, -10, [40, 13, 9], [2, 53, 24], { knee: UP }), p(0, 56, -10, [87, 60, 9], [2, 53, 24], { knee: UP, toe: [0.4, 1, 0] })] },
  "kettlebell-swing": { view: 25, pace: 0.75, weight: true, poses: [p(-28, 72, 66, [0, 8, 20], [-14, 56, 5], { knee: [1, 0, 0.4] }), p(0, 95, -3, [0, 8, 20], [50, 138, 5], { knee: [1, 0, 0.4] })] },
  "rudergeraet": { view: 18, pace: 1.1, prop: [-40, 20, 70, 20, 4], poses: [p(24, 34, 26, [62, 30, 8], [92, 62, 14], { knee: UP, toe: [0.5, 1, 0] }), p(-22, 34, -22, [62, 30, 8], [-20, 66, 14], { knee: UP, toe: [0.5, 1, 0], elbow: BACK })] },
  "fahrrad": { view: 22, pace: 0.18, flow: true, prop: [-12, 86, 8, 86, 6], poses: [0, -90, -180, -270].map(ride) },
};
