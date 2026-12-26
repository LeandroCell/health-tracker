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

/** Eine Zeile aus `health_requests`: wonach der Server gefragt hat und wann die letzte Antwort kam. */
export type AskedRow = { metric: string; day: string; asked_at: string; answered_at: string | null };

const latest = (times: (string | null)[]) => Math.max(-Infinity, ...times.map((time) => (time ? Date.parse(time) : -Infinity)));

/**
 * Welche weiteren Messwerte der Kurzbefehl schicken soll und für welchen Tag. null, wenn keine fehlen.
 * iOS bricht ihn mit einer Meldung ab, wenn es einen Messwert noch nie gab. Was davor kam, ist dann schon gesendet.
 * Deshalb steht höchstens ein unbekannter Messwert dabei, und zwar am Ende.
 */
export function nextValues(rows: AskedRow[], metrics: string[], now: Date, timeZone: string): { daysAgo: number; metrics: string[] } | null {
  const clock = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" });
  const known: { metric: string; own: AskedRow[] }[] = [];
  let unknown: string | undefined;
  for (const metric of metrics) {
    const own = rows.filter((row) => row.metric === metric);
    const answered = latest(own.map((row) => row.answered_at));
    const asked = latest(own.map((row) => row.asked_at));
    const isOpen = asked > answered;
    if (!own.length || (isOpen && +now - answered > 3 * DAY)) {
      // Beim ersten Mal fragt iOS vielleicht erst nach dem Zugriff, deshalb der zweite Versuch schon am nächsten Tag.
      if (+now - asked >= (own.length > 1 ? 7 : 1) * DAY) unknown ??= metric;
    } else if (!isOpen || +now - asked >= HOUR) {
      known.push({ metric, own });
    }
  }

  // Bis zum Mittag danach hat die Uhr alles übertragen. Was vorher kam, holt der Server danach noch einmal.
  const isDue = (own: AskedRow[], ago: number) => {
    const answered = own.find(({ day }) => day === dayAt(now, timeZone, ago))?.answered_at;
    if (!answered) return true;
    const noon = `${dayAt(now, timeZone, ago - 1)} 12:00`;
    return clock.format(now) >= noon && clock.format(new Date(answered)) < noon;
  };
  for (let ago = 1; ago <= DAYS_BACK; ago++) {
    const due = known.filter(({ own }) => isDue(own, ago)).map(({ metric }) => metric).slice(0, 3);
    if (due.length) return { daysAgo: ago, metrics: unknown ? [...due, unknown] : due };
  }
  return unknown ? { daysAgo: 1, metrics: [unknown] } : null;
}
