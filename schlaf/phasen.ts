/** Macht aus gespeicherten Schlafphasen Nächte. Eine Nacht geht am Ort von 18 bis 18 Uhr und zählt zum Tag des Aufwachens. */
import { nightsOf, type SleepSegment } from "../empfang/pruefen";
import { NEEDED } from "../heute/rechnen";
import { middleHalf } from "./rechnen";

export type Phase = SleepSegment["phase"];
/** Eine Zeile aus `sleep_segments`. */
export type StoredSegment = { start_at: string; end_at: string; phase: Phase; source: string; time_zone: string };
/** `from` und `to`: Minuten seit dem Einschlafen. `start` und `end`: Uhrzeit am Ort. */
export type Step = { phase: Phase; from: number; to: number; start: string; end: string };
export type PhaseNight = {
  day: string;
  asleep: string;
  awake: string;
  /** Der Zeitpunkt des Aufwachens, unabhängig vom Ort. */
  woke: number;
  /** Einschlafen und Aufwachen in Minuten nach 18 Uhr, nach der Uhr am Ort. */
  bed: number;
  rise: number;
  /** Wirkliche Minuten vom Einschlafen bis zum Aufwachen. */
  length: number;
  steps: Step[];
  minutes: Record<Phase, number>;
  /** Schlaf zu anderer Zeit, etwa mittags. Mit den Phasen zusammen ergibt er die Schlafdauer. */
  besides: number;
};

const MINUTE = 60_000;
/** Nach zwei Stunden ohne Messung beginnt ein anderer Schlaf. */
const APART = 120 * MINUTE;
const EVENING = 18 * 60;
const DAY = 24 * 60;
/** Dieselbe Reihenfolge wie bei den Tageswerten, siehe `choose` in heute/werte.ts. */
const SOURCES = ["manual", "apple", "garmin"];
/** Überschneiden sich Phasen, gilt die erste hier. Wach steht hinten, weil auch die Schlafdauer jede schlafende Minute zählt. */
const ORDER: Phase[] = ["deep", "rem", "core", "unspecified", "awake"];

type Piece = { phase: Phase; start: number; end: number };

const clockText = (minutes: number) => `${Math.floor(minutes / 60) % 24}:${String(minutes % 60).padStart(2, "0")}`;

/** Alle Nächte, die älteste zuerst. */
export function phaseNights(rows: StoredSegment[]): Map<string, PhaseNight> {
  const byDay = new Map<string, StoredSegment[]>();
  for (const [timeZone, list] of Map.groupBy(rows, (row) => row.time_zone)) {
    nightsOf(list.map((row) => ({ start: row.start_at, end: row.end_at, phase: row.phase })), timeZone)
      .forEach((day, index) => byDay.set(day, [...(byDay.get(day) ?? []), list[index]!]));
  }
  const nights = [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([day, list]) => nightFrom(day, list) ?? []);
  return new Map(nights.map((night) => [night.day, night]));
}

function nightFrom(day: string, rows: StoredSegment[]): PhaseNight | null {
  const source = SOURCES.find((name) => rows.some((row) => row.source === name));
  const own = rows.filter((row) => row.source === source);
  const blocks = blocksOf(flatten(own)).map((pieces) => {
    const asleep = pieces.map(({ phase }) => phase !== "awake");
    return pieces.slice(asleep.indexOf(true), asleep.lastIndexOf(true) + 1);
  });
  const main = blocks.reduce((best, block) => (asleepIn(block) > asleepIn(best) ? block : best), []);
  if (!main.length) return null;

  const format = new Intl.DateTimeFormat("en-GB", { timeZone: own[0]!.time_zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const clock = (time: number) => {
    const [hours, minutes] = format.format(time).split(":").map(Number) as [number, number];
    return hours * 60 + minutes;
  };
  const [start, end] = [main[0]!.start, main.at(-1)!.end];
  const bed = (clock(start) - EVENING + DAY) % DAY;
  const rise = (clock(end) - EVENING + DAY) % DAY;

  const lengths = ORDER.map((phase) => main.reduce((sum, piece) => sum + (piece.phase === phase ? piece.end - piece.start : 0), 0) / MINUTE);
  const [deep, rem, core, unspecified, awake] = lengths as [number, number, number, number, number];
  const all = blocks.reduce((sum, block) => sum + asleepIn(block), 0) / MINUTE;
  // Einzeln gerundet lägen die Phasen zusammen bis zu zwei Minuten neben der Schlafdauer.
  let sum = 0;
  const share = (minutes: number) => {
    const before = Math.round(sum);
    sum += minutes;
    return Math.round(sum) - before;
  };
  return {
    day, asleep: clockText(clock(start)), awake: clockText(clock(end)), woke: end, bed, rise: rise > bed ? rise : rise + DAY,
    length: Math.round((end - start) / MINUTE),
    steps: main.map((piece) => ({
      phase: piece.phase, from: (piece.start - start) / MINUTE, to: (piece.end - start) / MINUTE, start: clockText(clock(piece.start)), end: clockText(clock(piece.end)),
    })),
    minutes: { deep: share(deep), rem: share(rem), core: share(core), unspecified: share(unspecified), awake: Math.round(awake) },
    besides: share(all - deep - rem - core - unspecified),
  };
}

const asleepIn = (pieces: Piece[]) => pieces.reduce((sum, { phase, start, end }) => sum + (phase === "awake" ? 0 : end - start), 0);

/** Löst Überschneidungen auf. Heraus kommen Stücke hintereinander, gleiche Nachbarn sind verbunden. */
function flatten(rows: StoredSegment[]): Piece[] {
  const all = rows.map((row) => ({ phase: row.phase, start: Date.parse(row.start_at), end: Date.parse(row.end_at) }));
  const times = [...new Set(all.flatMap(({ start, end }) => [start, end]))].sort((a, b) => a - b);
  const pieces: Piece[] = [];
  times.slice(1).forEach((end, index) => {
    const start = times[index]!;
    const phase = ORDER.find((name) => all.some((piece) => piece.phase === name && piece.start <= start && piece.end >= end));
    const last = pieces.at(-1);
    if (!phase) return;
    if (last?.phase === phase && last.end === start) last.end = end;
    else pieces.push({ phase, start, end });
  });
  return pieces;
}

function blocksOf(pieces: Piece[]): Piece[][] {
  const blocks: Piece[][] = [];
  for (const piece of pieces) {
    const block = blocks.at(-1);
    if (block && piece.start - block.at(-1)!.end <= APART) block.push(piece);
    else blocks.push([piece]);
  }
  return blocks;
}

/** Wann die mittlere Hälfte der letzten 30 Nächte begonnen hat. `null`, solange es weniger als 14 sind. */
export function typicalTimes(nights: PhaseNight[]) {
  const beds = nights.slice(-30).map(({ bed }) => bed);
  if (beds.length < NEEDED) return null;
  const [from, to] = middleHalf(beds).map(Math.round) as [number, number];
  return { low: clockText(from + EVENING), high: clockText(to + EVENING), nights: beds.length, from, to };
}
