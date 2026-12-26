/** Jeder Eintrag ist ein Tropfen Tinte: Die Farbe zeigt die Stimmung, die Größe die Energie, die Wellen am Rand den Stress. */
export type Drop = { id: string; mood: number | null; energy: number | null; stress: number | null };

/** Dunkel, kräftig, hell. Von kalt nach warm, je Stufe auch anders hell. Kein Rot, das heißt in der App „auffällig“. Ohne Stimmung bleibt es Bleistift. */
export type Ink = readonly [deep: string, main: string, light: string];
const inks: Ink[] = [
  ["#1d1466", "#4a37c4", "#b9adff"],
  ["#0a3a86", "#2f7df0", "#b3dcff"],
  ["#04554f", "#0fae9b", "#a9f5df"],
  ["#a65f00", "#ffbe2e", "#fff0b5"],
  ["#99106a", "#ff5cae", "#ffd3e8"],
];
const pencil: Ink = ["#4a4a54", "#8e8e9a", "#dcdce4"];
export const inkOf = (mood: number | null) => (mood === null ? pencil : inks[mood - 1]!);

/** Größe zur Energie. Die Mitte gilt auch, wenn niemand etwas eingetragen hat. */
export const sizeOf = (energy: number | null) => 0.4 + 0.2 * (energy ?? 3);

/** Wellen am Rand: wie viele und wie hoch, gemessen am Radius. Ohne Stress ist der Tropfen rund. */
export const wavesOf = (stress: number | null) => ({ count: 4 + 2 * (stress ?? 1), height: 0.022 * ((stress ?? 1) - 1) });

/** Drei feste Zahlen von 0 bis 1 aus der Kennung. So fällt ein Eintrag immer an dieselbe Stelle. */
export const numbersOf = (id: string) => [0, 9, 24].map((start) => parseInt(id.slice(start, start + 4), 16) / 0xffff) as [number, number, number];

/** Was auf dem Blatt liegt: der angefangene Eintrag, der gerade gespeicherte, dann alle auf dieser Seite. Jeder nur einmal. */
export const layers = (draft: Drop | null, saved: Drop | undefined, others: Drop[]) =>
  [draft, saved, ...others].filter((drop, index, all) => drop && all.findIndex((other) => other?.id === drop.id) === index) as Drop[];

/** So viele Tropfen passen auf das Blatt, der neueste zuerst. */
export const MOST = 24;

export type Spot = { id: string; x: number; y: number; radius: number; turn: number; ink: Ink; waves: { count: number; height: number } };

/** Verteilt die Tropfen auf ein Blatt, das 2 hoch und 2 × `wide` breit ist. Zusammen füllen sie es etwa zu zwei Dritteln, egal wie viele es sind. */
export function spotsOf(drops: Drop[], wide: number): Spot[] {
  const shown = drops.slice(0, MOST);
  const area = shown.reduce((sum, { energy }) => sum + sizeOf(energy) ** 2, 0) * Math.PI;
  const scale = Math.min(0.62, Math.sqrt((0.68 * 4 * wide) / Math.max(area, 0.01)));
  // Einer allein liegt in der Mitte. Ab fünf hat jeder seinen festen Platz.
  const apart = Math.min(1, (shown.length - 1) / 4);
  return shown.map(({ id, mood, energy, stress }) => {
    const [x, y, turn] = numbersOf(id);
    return { id, x: apart * (x * 1.5 - 0.75) * wide, y: apart * (y * 1.4 - 0.7), radius: scale * sizeOf(energy), turn: turn * 2 * Math.PI, ink: inkOf(mood), waves: wavesOf(stress) };
  });
}

/** Umriss für die kleinen Tropfen, Radius 40 um die Mitte. */
export function outline(stress: number | null) {
  const { count, height } = wavesOf(stress);
  if (!height) return "M40 0A40 40 0 1 1-40 0A40 40 0 1 1 40 0Z";
  const points = Array.from({ length: count * 10 }, (_, index) => {
    const angle = (index / (count * 10)) * 2 * Math.PI;
    const radius = 40 * (1 - height) * (1 + height * Math.sin(count * angle));
    return `${(radius * Math.cos(angle)).toFixed(1)} ${(radius * Math.sin(angle)).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
}
