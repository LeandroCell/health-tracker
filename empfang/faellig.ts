import { nightsOf } from "./pruefen";

/** Eine Zeile aus `daily_metrics`. */
export type SavedRow = { day: string; metric: string; updated_at: string };

export const DAYS_BACK = 7;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Kalendertag am Ort, `ago` Tage vor heute. Gerechnet in UTC, dort hat jeder Tag 24 Stunden. */
export function dayAt(now: Date, timeZone: string, ago: number) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(now);
  return new Date(Date.parse(`${today}T00:00:00Z`) - ago * 24 * HOUR).toISOString().slice(0, 10);
}

/**
 * Was der Kurzbefehl als Nächstes schicken soll: vor wie vielen Tagen der Tag war, 0 für die letzte Nacht, null für nichts.
 * Eine Aufgabe pro Start, denn er läuft bei jedem Öffnen einer App und muss schnell fertig sein.
 */
export function nextTask(rows: SavedRow[], now: Date, timeZone: string): number | null {
  const age = (ago: number, isWanted: (metric: string) => boolean) => {
    const day = dayAt(now, timeZone, ago);
    const times = rows.filter((row) => row.day === day && isWanted(row.metric)).map((row) => Date.parse(row.updated_at));
    return times.length ? +now - Math.max(...times) : Infinity;
  };
  const isSleep = (metric: string) => metric === "sleep_minutes";
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));

  const due: number[] = [];
  // Wer weiterschläft, bekommt nach einer Stunde den neuen Wert.
  if (hour >= 5 && hour < 14 && age(0, isSleep) >= HOUR) due.push(0);
  // Schlaf kommt schon am Morgen an und sagt nichts darüber, ob der ganze Tag da ist.
  const other = (metric: string) => !isSleep(metric);
  if (age(1, other) >= 3 * HOUR) due.push(1);
  for (let ago = 2; ago <= DAYS_BACK; ago++) if (age(ago, other) === Infinity) due.push(ago);
  // Reihum nach der Uhrzeit, sonst hält ein Tag ganz ohne Messungen alle anderen auf.
  return due.length ? due[Math.floor(+now / 60_000) % due.length]! : null;
}

/**
 * Vor wie vielen Tagen die jüngste Nacht war, die eine Dauer, aber noch keine Phasen hat. null, wenn keine fehlt.
 * So füllt der neue Kurzbefehl die letzte Woche auf, die der alte nur mit der Dauer geschickt hat.
 */
export function nightWithoutPhases(rows: SavedRow[], starts: string[], now: Date, timeZone: string): number | null {
  const known = new Set(nightsOf(starts.map((start) => ({ start })), timeZone));
  for (let ago = 0; ago <= DAYS_BACK; ago++) {
    const day = dayAt(now, timeZone, ago);
    if (!known.has(day) && rows.some((row) => row.day === day && row.metric === "sleep_minutes")) return ago;
  }
  return null;
}

/** Eine Zeile aus `health_requests`: wonach der Server gefragt hat, wann die letzte Antwort kam und wie oft seit den letzten Messungen nichts kam. */
export type AskedRow = { metric: string; day: string; asked_at: string; answered_at: string | null; misses: number };

/** So oft fragt der Server nach einem Tag, zu dem nichts kommt. */
const TRIES = 3;
/** So lange nach einer unbeantworteten Frage kommt nichts dran, was wieder abbrechen könnte. */
const REST = 3 * HOUR;

const isOpen = ({ asked_at, answered_at }: AskedRow) => !answered_at || Date.parse(asked_at) > Date.parse(answered_at);

/**
 * Welche weiteren Messwerte der Kurzbefehl schicken soll und für welchen Tag. null, wenn keine fehlen.
 * iOS bricht ihn mit einer Meldung ab, wenn es einen Messwert noch nie gab. Was davor kam, ist dann schon gesendet.
 * Deshalb stehen bis zu drei verlässliche Messwerte vorn und dahinter höchstens einer, der abbrechen könnte:
 * Von ihm kamen noch nie Messungen, oder die letzte Frage blieb offen, oder es geht um einen Tag, der schon einmal scheiterte.
 */
export function nextValues(rows: AskedRow[], metrics: string[], now: Date, timeZone: string): { daysAgo: number; metrics: string[] } | null {
  const clock = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" });
  const since = (time: string) => +now - Date.parse(time);
  const time = clock.format(now);
  const today = Date.parse(`${time.slice(0, 10)}T00:00:00Z`);
  const dayBefore = (ago: number) => new Date(today - ago * DAY).toISOString().slice(0, 10);
  const days = Array.from({ length: DAYS_BACK }, (_, index) => ({ ago: index + 1, day: dayBefore(index + 1), noon: `${dayBefore(index)} 12:00` }));

  const isDue = (row: AskedRow | undefined, noon: string) => {
    if (!row) return true;
    if (row.misses >= TRIES) return false;
    if (isOpen(row)) return true;
    // Bis zum Mittag danach hat die Uhr alles übertragen. Was vorher kam, holt der Server danach noch einmal.
    if (time >= noon && clock.format(new Date(row.answered_at!)) < noon) return true;
    // Ein gesperrtes iPhone findet manchmal nichts, deshalb zählt eine leere Antwort nicht gleich.
    return row.misses > 0 && since(row.answered_at!) >= DAY;
  };

  const state = metrics.map((metric) => {
    const own = rows.filter((row) => row.metric === metric).sort((a, b) => Date.parse(b.asked_at) - Date.parse(a.asked_at));
    const due = days.flatMap(({ ago, day, noon }) => {
      const row = own.find((item) => item.day === day);
      return isDue(row, noon) ? [{ ago, misses: row?.misses ?? 0, failed: !!row && isOpen(row) }] : [];
    });
    // Alles, was seit der letzten Antwort offen blieb. Je länger nichts kommt, desto seltener fragt der Server.
    const answered = own.findIndex((row) => !isOpen(row));
    const failed = (answered < 0 ? own : own.slice(0, answered)).reduce((sum, { misses }) => sum + misses, 0);
    const isKnown = own.some(({ misses }) => misses === 0);
    // Beim ersten Mal fragt iOS vielleicht erst nach dem Zugriff, deshalb der zweite Versuch schon am nächsten Tag.
    const wait = failed === 0 ? 0 : isKnown ? [REST, DAY][failed - 1] ?? 7 * DAY : failed === 1 ? DAY : 7 * DAY;
    return { metric, due, isSafe: isKnown && failed === 0, isReady: !failed || since(own[0]!.asked_at) >= wait };
  });

  const canRisk = !rows.some((row) => isOpen(row) && since(row.asked_at) < REST);
  const risky = canRisk ? state.filter(({ isSafe, isReady, due }) => isReady && due.some(({ failed }) => failed || !isSafe)) : [];
  for (const { ago } of days) {
    const group = state.filter(({ isSafe, due }) => isSafe && due.some((day) => day.ago === ago && !day.failed)).slice(0, 3);
    if (!group.length) continue;
    const last = risky.find(({ isSafe, due }) => due.some((day) => day.ago === ago && (day.failed || !isSafe)));
    return { daysAgo: ago, metrics: [...group, ...(last ? [last] : [])].map(({ metric }) => metric) };
  }
  if (!risky.length) return null;
  // Liegt es an einem bestimmten Tag, kommen erst die anderen dran.
  const [first] = risky[0]!.due.toSorted((a, b) => a.misses - b.misses || a.ago - b.ago);
  return { daysAgo: first!.ago, metrics: [risky[0]!.metric] };
}
