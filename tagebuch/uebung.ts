import type { Draft } from "./eintrag";
import { localTime } from "./zeit";

export const kinds = { breathing: "Atemübung", meditation: "Meditation" } as const;
export type Kind = keyof typeof kinds;

export const DURATIONS = [1, 3, 5, 10, 20];

/** Eine laufende oder gerade beendete Übung. Nach dem ersten Versuch zu speichern gilt „tried“. Alle Zeiten sind Zeitpunkte, denn im Hintergrund hält das iPhone jeden Zähler an. */
export type Session = { id: string; kind: Kind; minutes: number; startedAt: number; stoppedAt: number | null; tried?: true };

const MINUTE = 60_000;
const IN = 4_000;
const OUT = 6_000;

export function sessionAt({ minutes, startedAt, stoppedAt }: Session, now: number) {
  const total = minutes * MINUTE;
  const elapsed = Math.min(Math.max((stoppedAt ?? now) - startedAt, 0), total);
  const state = elapsed === total ? "complete" : stoppedAt === null ? "running" : "stopped";
  return { elapsed, fullMinutes: Math.floor(elapsed / MINUTE), state } as const;
}

export const phaseAt = (elapsed: number) => (elapsed % (IN + OUT) < IN ? "in" : "out");

/** Restzeit als „4:59“. Aufgerundet, damit 0:00 erst am Ende erscheint. */
export function clockText(left: number) {
  const seconds = Math.ceil(left / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Eintrag fürs Tagebuch. Es zählt der Beginn, auch wenn das Speichern erst später klappt. */
export function toDraft({ id, kind, startedAt }: Session, minutes: number, timeZone: string): Draft {
  const start = new Date(startedAt);
  return {
    id, local: localTime(start, timeZone), before: start.toISOString(), timeZone,
    mood: null, energy: null, stress: null, caffeine: "", alcohol: "", breathing: "", meditation: "", note: "", custom: {},
    [kind]: String(minutes),
  };
}
