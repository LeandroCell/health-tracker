import { localDay } from "../diagramme/zeitraum";
import { shiftDay } from "../heute/rechnen";
import { isId } from "../tagebuch/eintrag";
import { isTimeZone } from "../tagebuch/zeit";
import type { IconName } from "../ui/symbole";

export const MAX_HABITS = 12;
export const MAX_NAME = 40;
/** So viele Tage lassen sich abhaken, heute mitgezählt. */
export const OPEN_DAYS = 7;
/** So weit darf die Uhr des Geräts abweichen. Sonst scheiterte ein Haken kurz nach Mitternacht. */
const TOLERANCE = 5 * 60_000;

/** Symbole zur Auswahl. Die Tabelle nimmt nur Kleinbuchstaben. */
export const symbols = {
  check: "Haken", drop: "Wasser", leaf: "Blatt", dumbbell: "Training", steps: "Schritte", book: "Buch", pen: "Stift",
  phone: "Handy", moon: "Mond", sun: "Sonne", heart: "Herz", wind: "Atem", fork: "Essen", music: "Musik", star: "Stern",
} as const satisfies Partial<Record<IconName, string>>;
export type Symbol = keyof typeof symbols;
/** Gewohnheiten mit diesem Symbol hakt ein Training in der App selbst ab. */
export const TRAINING: Symbol = "dumbbell";
export const isSymbol = (value: unknown): value is Symbol => typeof value === "string" && Object.hasOwn(symbols, value);

/** Kennt die App das gespeicherte Symbol nicht, zeigt sie einen Haken. */
export const iconOf = ({ symbol }: { symbol: string }): Symbol => (isSymbol(symbol) ? symbol : "check");

/** Was das Formular schickt. */
export type HabitDraft = { id: string; name: string; symbol: string; goal: number };
export type Check = { habitId: string; day: string; done: boolean };

const RELOAD = "Lade die Seite neu und versuch es noch einmal.";
const fields = (input: unknown) => (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;

/** Prüft, was der Browser schickt. Danach passt es in die Tabelle. */
export function parseHabit(input: unknown): { error: string } | { habit: { id: string; name: string; symbol: Symbol; weekly_goal: number } } {
  const { id, name, symbol, goal } = fields(input);
  // Das Zeichen NUL kann Postgres nicht speichern.
  const text = typeof name === "string" ? name.replaceAll("\0", "").replace(/\s+/g, " ").trim() : "";
  if (!isId(id) || !isSymbol(symbol)) return { error: RELOAD };
  if (!text) return { error: "Gib der Gewohnheit einen Namen." };
  if ([...text].length > MAX_NAME) return { error: `Der Name ist zu lang. Möglich sind ${MAX_NAME} Zeichen.` };
  if (typeof goal !== "number" || !Number.isInteger(goal) || goal < 1 || goal > 7) return { error: "Wähl ein Ziel von 1 bis 7 Tagen pro Woche." };
  return { habit: { id, name: text, symbol, weekly_goal: goal } };
}

export function parseCheck(input: unknown, now: Date): { error: string } | Check {
  const { habitId, day, done, timeZone } = fields(input);
  if (!isId(habitId) || typeof done !== "boolean" || !isTimeZone(timeZone)) return { error: RELOAD };
  const around = (shift: number) => localDay(new Date(now.getTime() + shift), timeZone);
  // Texte wie „2026-01-15“ lassen sich vergleichen. Was kein Tag ist, fällt beim Zurückrechnen auf.
  const real = typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) && shiftDay(day, 0) === day;
  if (!real || day > around(TOLERANCE)) return { error: "Dieser Tag lässt sich noch nicht abhaken." };
  if (day < shiftDay(around(-TOLERANCE), 1 - OPEN_DAYS)) return { error: "Dieser Tag liegt zu weit zurück. Nachtragen geht für die letzten sieben Tage." };
  return { habitId, day, done };
}
