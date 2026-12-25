/** Die Jahresringe: Jede Woche ist ein Ring aus sieben Stücken, außen die laufende. Gezeichnet wird woanders. */
import { shiftDay } from "../heute/rechnen";
import { type Habit, checksPerWeek, weekStart } from "./rechnen";

export const RINGS = 12;
const PIECES = 7;

export type Piece = {
  day: string;
  /** Abgehakt, frei geblieben oder noch nicht gekommen. */
  state: "done" | "free" | "ahead";
  /** Helligkeit eines Hakens an dieser Stelle, von fast 0 bis 1. */
  light: number;
};
/** Geschlossen heißt: Das Wochenziel ist erreicht. */
export type Ring = { closed: boolean; pieces: Piece[] };

/** Die letzten zwölf Wochen, die älteste zuerst. */
export function ringsOf({ goal, days }: Pick<Habit, "goal" | "days">, today: string): Ring[] {
  const done = new Set(days);
  const weeks = checksPerWeek(days, today);
  return Array.from({ length: RINGS }, (_, index) => {
    const start = shiftDay(weekStart(today), (index - RINGS + 1) * PIECES);
    const closed = (weeks.get(start) ?? 0) >= goal;
    const age = (index + 1) / RINGS;
    const light = index === RINGS - 1 ? 1 : closed ? 0.42 + 0.58 * age : 0.2 + 0.4 * age;
    return {
      closed,
      pieces: Array.from({ length: PIECES }, (_, piece) => {
        const day = shiftDay(start, piece);
        return { day, state: day > today ? "ahead" : done.has(day) ? "done" : "free", light };
      }),
    };
  });
}

/** Lage eines Stücks um die Mitte, in Pixeln und Bogenmaß. Montag beginnt oben, dann geht es im Uhrzeigersinn. */
export function placeOf(ring: number, piece: number): { radius: number; width: number; from: number; to: number } {
  const current = ring === RINGS - 1;
  const radius = 70 + ring * 8.6 + (current ? 5 : 0);
  const width = current ? 10 : 5;
  // Die Enden sind rund und ragen je eine halbe Strichstärke hinaus.
  const gap = (width + 3) / radius;
  const start = -Math.PI / 2 + (piece * 2 * Math.PI) / PIECES;
  return { radius, width, from: start + gap / 2, to: start + (2 * Math.PI) / PIECES - gap / 2 };
}
