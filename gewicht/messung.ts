import { isId } from "../tagebuch/eintrag";

const VIEWS = ["front", "side", "back"];
export const PARTS = ["neck", "chest", "waist", "hip", "arm", "forearm", "thigh", "calf"];

/** So steht eine Messung in der Datenbank. */
export type Row = { day: string; weight: number; note: string; details: Details };
/** So benutzt sie die Seite. Die Namen stammen aus dem ursprünglichen Tracker. */
export type Entry = { date: string; weight: number; note: string } & Details;
type Details = {
  photos?: Record<string, string>;
  m?: Record<string, number>;
  src?: Record<string, string>;
  marks?: Record<string, number[]>;
  look?: { r: string; s: number; t: string }[];
};
export type Profile = { height: number; age: number; goal: number; auto: boolean };

/** Eine Eingabe, die wir ablehnen. Der Text ist für die Person bestimmt. */
export class Refused extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isBetween = (value: unknown, low: number, high: number): value is number => typeof value === "number" && value >= low && value <= high;
/** Das Zeichen NUL kann Postgres nicht speichern. */
const clean = (value: unknown, length: number) => (typeof value === "string" ? value.replaceAll("\0", "").trim().slice(0, length) : "");

/** Behält nur bekannte Namen mit gültigem Wert. */
function pick<T>(value: unknown, names: string[], valid: (value: unknown) => value is T) {
  const found = isObject(value) ? names.flatMap((name) => (valid(value[name]) ? [[name, value[name]] as const] : [])) : [];
  return found.length ? Object.fromEntries(found) : undefined;
}

export function parseDay(value: unknown) {
  const day = typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  if (!day || Number.isNaN(+day) || day.toISOString().slice(0, 10) !== value) throw new Refused("Das Datum stimmt nicht.");
  return value;
}

export function parseEntry(input: unknown, now: Date): Row {
  const entry = isObject(input) ? input : {};
  const day = parseDay(entry.date);
  if (day < "2000-01-01") throw new Refused("Das Datum liegt zu weit zurück.");
  // Einen Tag Spielraum, denn in anderen Zeitzonen ist schon morgen.
  if (day > new Date(+now + 864e5).toISOString().slice(0, 10)) throw new Refused("Das Datum liegt in der Zukunft.");
  if (!isBetween(entry.weight, 30, 350)) throw new Refused("Das Gewicht muss zwischen 30 und 350 kg liegen.");
  const look = Array.isArray(entry.look) ? entry.look.filter(isObject).slice(0, 8) : [];
  const details = {
    photos: pick(entry.photos, VIEWS, isId),
    m: pick(entry.m, PARTS, (value) => isBetween(value, 10, 250)),
    src: pick(entry.src, PARTS, (value): value is string => value === "tape" || value === "claude"),
    marks: pick(entry.marks, PARTS, (value): value is number[] => Array.isArray(value) && value.length === 3 && value.every((part) => isBetween(part, 0, 1))),
    look: look.length ? look.map(({ r, s, t }) => ({ r: clean(r, 80), s: isBetween(s, 0, 4) ? s : 0, t: clean(t, 400) })) : undefined,
  };
  // Ohne die leeren Felder, damit derselbe Eintrag beim zweiten Senden gleich aussieht.
  return { day, weight: entry.weight, note: clean(entry.note, 2000), details: JSON.parse(JSON.stringify(details)) };
}

export const toEntry = ({ day, weight, note, details }: Row): Entry => ({ ...details, date: day, weight, note });

export function parseProfile(input: unknown): Profile {
  const { height, age, goal, auto } = isObject(input) ? input : {};
  if (!isBetween(height, 120, 230)) throw new Refused("Die Größe muss zwischen 120 und 230 cm liegen.");
  if (!isBetween(age, 14, 100) || !Number.isInteger(age)) throw new Refused("Das Alter muss zwischen 14 und 100 Jahren liegen.");
  if (!isBetween(goal, 30, 250)) throw new Refused("Das Zielgewicht muss zwischen 30 und 250 kg liegen.");
  return { height, age, goal, auto: auto === true };
}
