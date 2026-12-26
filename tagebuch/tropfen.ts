/** Jeder Eintrag ist ein leuchtender Tropfen: Die Farbe zeigt die Stimmung, die Größe die Energie, die Wellen am Rand den Stress. */
export type Drop = { id: string; mood: number | null; energy: number | null; stress: number | null };

/**
 * Mitte, Körper, Rand, aufgebaut wie die Farben der Form auf „Heute“ (heute/form.tsx): innen dunkel, außen leuchtend.
 * Von kalt nach warm. Kein Rot, das heißt in der App „auffällig“. Ohne Stimmung bleibt der Tropfen grau.
 */
export type Ink = readonly [deep: string, main: string, light: string];
const inks: Ink[] = [
  ["#2b1470", "#7446e0", "#cdb6ff"],
  ["#0a2c74", "#2c7bf0", "#a3dcff"],
  ["#04463f", "#0aa287", "#8df5c8"],
  ["#7a3a02", "#f09a1c", "#ffe08a"],
  ["#7c1450", "#f0568f", "#ffc6b4"],
];
const pencil: Ink = ["#46464e", "#84848e", "#d9d9e2"];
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

/** Verteilt die Tropfen auf ein Blatt, das 2 hoch und 2 × `wide` breit ist. Zusammen füllen sie es etwa zur Hälfte, egal wie viele es sind. */
export function spotsOf(drops: Drop[], wide: number): Spot[] {
  const shown = drops.slice(0, MOST);
  const area = shown.reduce((sum, { energy }) => sum + sizeOf(energy) ** 2, 0) * Math.PI;
  const scale = Math.min(0.62, Math.sqrt((0.5 * 4 * wide) / Math.max(area, 0.01)));
  // Einer allein liegt in der Mitte. Ab fünf fällt jeder an seine eigene Stelle.
  const apart = Math.min(1, (shown.length - 1) / 4);
  const spots = shown.map(({ id, mood, energy, stress }) => {
    const [x, y, turn] = numbersOf(id);
    return { id, x: apart * (x * 1.8 - 0.9) * wide, y: apart * (y * 1.8 - 0.9), radius: scale * sizeOf(energy), turn: turn * 2 * Math.PI, ink: inkOf(mood), waves: wavesOf(stress) };
  });
  // Dann weichen sie einander aus, damit sie rund bleiben. Am Rand dürfen sie ein Stück hinausragen.
  for (let round = 0; round < 60; round++) {
    spots.forEach((one, index) => {
      for (const other of spots.slice(index + 1)) {
        const [dx, dy] = [other.x - one.x, other.y - one.y];
        const dist = Math.hypot(dx, dy);
        const push = ((one.radius + other.radius) * 1.06 - dist) / 2;
        if (push <= 0) continue;
        const [sideX, sideY] = dist > 0.001 ? [dx / dist, dy / dist] : [Math.cos(other.turn), Math.sin(other.turn)];
        one.x -= sideX * push;
        one.y -= sideY * push;
        other.x += sideX * push;
        other.y += sideY * push;
      }
    });
    for (const spot of spots) {
      const [right, top] = [wide, 1].map((edge) => Math.max(0, edge - 0.8 * spot.radius)) as [number, number];
      spot.x = Math.min(right, Math.max(-right, spot.x));
      spot.y = Math.min(top, Math.max(-top, spot.y));
    }
  }
  return spots;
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
