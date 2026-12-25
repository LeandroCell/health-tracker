/** Was auf der Seite steht. Kein Tadel: Eine gerissene Serie heißt „Neue Serie“, eine Null steht nirgends groß. */
import { shiftDay } from "../heute/rechnen";
import { OPEN_DAYS } from "./eingabe";
import type { Progress } from "./rechnen";

const units = { day: ["Tag", "Tage"], week: ["Woche", "Wochen"] } as const;
const unitWord = (unit: Progress["unit"], count: number) => units[unit][count === 1 ? 0 : 1];

export const unitText = (unit: Progress["unit"], count: number) => `${count} ${unitWord(unit, count)}`;

export const goalText = (goal: number) => (goal === 7 ? "Jeden Tag" : `${goal}-mal pro Woche`);

/** Für die Mitte der Scheibe. Ohne Zahl steht dort das Symbol. */
export function center(goal: number, { unit, streak, week, best }: Progress): { number?: number; text: string } {
  if (streak > 0) return { number: streak, text: `${unitWord(unit, streak)} in\u00a0Folge` };
  if (unit === "week" && week > 0) return { number: week, text: `von ${goal}` };
  return { text: best > 0 ? "Neue Serie" : "Abhaken" };
}

/** Der Satz unter dem Namen. */
export function status(goal: number, { unit, week }: Progress, doneToday: boolean): string {
  const today = doneToday ? "Heute ist erledigt." : "Heute ist noch offen.";
  if (unit === "day") return today;
  return week >= goal ? `Wochenziel erreicht, ${week} von ${goal}.` : `${week} von ${goal} diese Woche. ${today}`;
}

/** Die Tage, die sich abhaken lassen, heute zuletzt. */
export const lastDays = (today: string) => Array.from({ length: OPEN_DAYS }, (_, index) => shiftDay(today, index + 1 - OPEN_DAYS));

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("de-DE", { ...options, timeZone: "UTC" });
const [weekday, fullWeekday, date] = [format({ weekday: "short" }), format({ weekday: "long" }), format({ day: "numeric", month: "long" })];

export function dayName(day: string, today: string): { short: string; long: string } {
  const instant = new Date(`${day}T00:00:00Z`);
  if (day === today) return { short: "Heute", long: `heute, ${date.format(instant)}` };
  return { short: weekday.format(instant), long: `${fullWeekday.format(instant)}, ${date.format(instant)}` };
}
