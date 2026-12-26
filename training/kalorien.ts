import type { Exercise } from "./uebungen";

export type Body = { weight: number; height: number | null; age: number | null };
/** Was wirklich gemacht wurde: Sekunden Arbeit und Pause, dazu die geplante Pause. */
export type Done = { exercise: Exercise; work: number; rest: number; planned: number };

/**
 * Anstrengung in MET, dem Vielfachen des Ruheumsatzes. Werte nach dem „Compendium of Physical Activities“ (2011).
 * Sie gelten für das Training samt der üblichen Pausen.
 */
const special: Record<string, number> = {
  burpees: 8, sprungkniebeuge: 8, "sprung-ausfallschritt": 8, bergsteiger: 8, hampelmann: 8, knieheben: 8, "kettlebell-swing": 8,
  rudergeraet: 7, fahrrad: 6.8, kniebeuge: 5, frontkniebeuge: 5, "goblet-squat": 5, "bulgarische-kniebeuge": 5, kreuzheben: 6,
};
export function metOf({ key, group, equipment, main, support }: Exercise) {
  if (special[key]) return special[key];
  if (group === "stretch") return 2.3;
  if (group === "warmup") return 2.8;
  if (equipment === "body") return 3.8;
  // Freie Übungen mit vielen Muskeln strengen mehr an als ein einzelnes Gelenk an der Maschine.
  return (equipment === "barbell" || equipment === "frame") && main.length + support.length >= 3 ? 6 : 3.5;
}
/** Eine Pause, die länger dauert als geplant, zählt nur wie ruhiges Stehen. */
const IDLE = 1.3;

/** Ruheumsatz in kcal pro Minute nach Mifflin-St Jeor, mit der Formel für Männer wie im Gewicht-Tab. Ohne Größe und Alter grob 1 kcal je Kilo und Stunde. */
export const restingRate = ({ weight, height, age }: Body) =>
  height && age ? (10 * weight + 6.25 * height - 5 * age + 5) / 1440 : weight / 60;

/** `total` samt Ruheumsatz, `extra` nur das, was das Training dazugibt. */
export function burned(done: Done[], body: Body) {
  const rate = restingRate(body);
  let [total, minutes] = [0, 0];
  for (const { exercise, work, rest, planned } of done) {
    const usual = work + Math.min(rest, planned);
    const idle = Math.max(rest - planned, 0);
    total += (rate * (metOf(exercise) * usual + IDLE * idle)) / 60;
    minutes += (usual + idle) / 60;
  }
  return { total: Math.round(total), extra: Math.max(Math.round(total - rate * minutes), 0) };
}
