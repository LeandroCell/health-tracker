/** Morgenbericht und Rückblick: welcher Tag gemeint ist und was im Tagebuch dazu steht. Tage sind Texte wie „2026-12-22“. */
import { localDay } from "../diagramme/zeitraum";
import type { PhaseNight } from "../schlaf/phasen";
import { type Entry, scales } from "../tagebuch/eintrag";
import { localTime } from "../tagebuch/zeit";
import type { IconName } from "../ui/symbole";
import { shiftDay } from "./rechnen";

export type Part = "morning" | "evening";
/** `now`: Minuten seit Mitternacht des Tages. Nach Mitternacht läuft der Rückblick weiter, dann sind es mehr als 1440. */
export type Moment = { part: Part | null; day: string; now: number };

export const MIDNIGHT = 24 * 60;
const [MORNING, NOON, EVENING] = [4 * 60, 12 * 60, 18 * 60];

const minutesOf = (instant: Date, timeZone: string) => {
  const [hours, minutes] = localTime(instant, timeZone).slice(11).split(":").map(Number) as [number, number];
  return hours * 60 + minutes;
};
/** Uhrzeit aus Minuten nach Mitternacht. Der Vorabend zählt negativ. */
export function clockText(minutes: number): string {
  const clock = ((minutes % MIDNIGHT) + MIDNIGHT) % MIDNIGHT;
  return `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, "0")}`;
}

/** Ab drei Stunden ist es eine Nacht. Wer schon am Vorabend wieder wach war, hat danach wohl ohne Uhr geschlafen. */
export const isNight = ({ rise, length }: Pick<PhaseNight, "rise" | "length">) => length >= 180 && rise > MIDNIGHT - EVENING;

/** Bis 4 Uhr gehört die Nacht noch zum vergangenen Tag. Mittags zeigt „Heute“ keinen Bericht. */
export function momentOf(instant: Date, timeZone: string): Moment {
  const day = localDay(instant, timeZone);
  const now = minutesOf(instant, timeZone);
  if (now < MORNING) return { part: "evening", day: shiftDay(day, -1), now: now + MIDNIGHT };
  return { part: now < NOON ? "morning" : now < EVENING ? null : "evening", day, now };
}

/** Eine Zeile aus `entries`, ohne Notiz und eigene Felder. */
export type DiaryRow = Omit<Entry, "id" | "note" | "custom">;
export type DiaryEvent = { at: number; icon: "drop" | "wind" | "pen" };
type Last = { value: number; time: string };
export type Diary = {
  count: number;
  mood: Last | null;
  energy: Last | null;
  stress: Last | null;
  caffeine: { total: number; last?: string } | null;
  alcohol: number | null;
  /** Minuten mit Atemübung und Meditation. */
  pause: number | null;
  /** Älteste zuerst. */
  events: DiaryEvent[];
};

/** Was an einem Tag im Tagebuch steht. Nach Mitternacht beginnt der nächste Tag, am Ort des Eintrags. */
export function diaryOf(rows: DiaryRow[], day: string): Diary | null {
  const own = rows.filter((row) => localDay(new Date(row.occurred_at), row.time_zone) === day)
    .sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at))
    .map((row) => ({ ...row, at: minutesOf(new Date(row.occurred_at), row.time_zone) }));
  if (!own.length) return null;
  const last = (key: "mood" | "energy" | "stress"): Last | null => {
    const row = own.findLast((entry) => entry[key] !== null);
    return row ? { value: row[key]!, time: clockText(row.at) } : null;
  };
  const sum = (...keys: ("caffeine_mg" | "alcohol_drinks" | "breathing_minutes" | "meditation_minutes")[]) => {
    const known = own.flatMap((row) => keys.flatMap((key) => row[key] ?? []));
    return known.length ? known.reduce((total, value) => total + value, 0) : null;
  };
  const [caffeine, cup] = [sum("caffeine_mg"), own.findLast((row) => row.caffeine_mg)];
  return {
    count: own.length,
    mood: last("mood"),
    energy: last("energy"),
    stress: last("stress"),
    caffeine: caffeine === null ? null : { total: caffeine, ...(cup && { last: clockText(cup.at) }) },
    alcohol: sum("alcohol_drinks"),
    pause: sum("breathing_minutes", "meditation_minutes"),
    events: own.map((row) => ({ at: row.at, icon: row.breathing_minutes || row.meditation_minutes ? "wind" : row.caffeine_mg ? "drop" : "pen" })),
  };
}

export type ReportRow = { name: string; value: string; detail?: string; badge: { icon: IconName; color: string } };

const looks = { mood: { icon: "heart", color: "#d7263d" }, energy: { icon: "sun", color: "#b25e00" }, stress: { icon: "pulse", color: "#5856d6" } } as const;
const number = (value: number) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });

/** Die Zeilen zum Tagebuch. Was niemand eingetragen hat, fehlt. */
export function diaryRows({ mood, energy, stress, caffeine, alcohol, pause }: Diary): ReportRow[] {
  const last = { mood, energy, stress };
  const rows: ReportRow[] = scales.flatMap(({ key, name, words }) => {
    const entry = last[key];
    return entry ? { name, value: words[entry.value - 1]!, detail: `Um ${entry.time} Uhr`, badge: looks[key] } : [];
  });
  if (caffeine) rows.push({ name: "Koffein", value: `${number(caffeine.total)} mg`, detail: caffeine.last && `Zuletzt um ${caffeine.last} Uhr`, badge: { icon: "drop", color: "#8a5a2b" } });
  if (alcohol !== null) rows.push({ name: "Alkohol", value: `${number(alcohol)} ${alcohol === 1 ? "Getränk" : "Getränke"}`, badge: { icon: "flask", color: "#a046b8" } });
  if (pause) rows.push({ name: "Atmen und Meditation", value: `${number(pause)} Min.`, badge: { icon: "wind", color: "#0a7f8c" } });
  return rows;
}
