/** Zeiträume der Diagramme. Tage sind Texte wie „2026-12-22“ und werden in UTC gerechnet, damit die Zeitzone des Rechners egal ist. */

export const views = ["tag", "woche", "monat", "jahr"] as const;
export type View = (typeof views)[number];

/** `day` ist irgendein Tag im Zeitraum. Beim Wechsel der Ansicht bleibt er stehen. */
export type Period = { view: View; day: string };

/** Ein Platz auf der waagrechten Achse: eine Stunde (Schlüssel: Beginn in UTC), ein Tag oder ein Monat. */
export type Slot = { key: string; label: string; tick?: string; /** Fällt weg, wenn wenig Platz ist. */ minorTick?: boolean };

const EARLIEST = "1900-01-01";
const HOUR = 3_600_000;

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

const inUtc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("de-DE", { ...options, timeZone: "UTC" });
const weekday = inUtc({ weekday: "short" });
const dayAndMonth = inUtc({ weekday: "long", day: "numeric", month: "long" });
const monthLetter = inUtc({ month: "narrow" });
const titles = {
  tag: inUtc({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  woche: inUtc({ day: "numeric", month: "long", year: "numeric" }),
  monat: inUtc({ month: "long", year: "numeric" }),
  jahr: inUtc({ year: "numeric" }),
};

/** Welcher Tag ist zu diesem Zeitpunkt an diesem Ort? */
export function localDay(instant: Date, timeZone: string): string {
  // Schweden schreibt Daten wie wir sie speichern: Jahr-Monat-Tag.
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(instant);
}

/** Erster und letzter Tag. Die Woche beginnt am Montag. */
export function bounds({ view, day }: Period): { first: string; last: string } {
  const date = toDate(day);
  const [year, month, dayOfMonth] = [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
  const between = (first: number, last: number) => ({ first: toDay(new Date(first)), last: toDay(new Date(last)) });
  switch (view) {
    case "tag":
      return { first: day, last: day };
    case "woche": {
      const monday = dayOfMonth - ((date.getUTCDay() + 6) % 7);
      return between(Date.UTC(year, month, monday), Date.UTC(year, month, monday + 6));
    }
    case "monat":
      return between(Date.UTC(year, month, 1), Date.UTC(year, month + 1, 0));
    case "jahr":
      return between(Date.UTC(year, 0, 1), Date.UTC(year, 11, 31));
  }
}

/** Der Zeitraum davor (-1) oder danach (1). Leer, wenn es dort nichts geben kann. */
export function shiftPeriod(period: Period, step: -1 | 1, today: string): Period | null {
  const { first, last } = bounds(period);
  const neighbour = toDate(step === 1 ? last : first);
  neighbour.setUTCDate(neighbour.getUTCDate() + step);
  const target = bounds({ view: period.view, day: toDay(neighbour) });
  if (target.first > today || target.first < EARLIEST) return null;
  return { view: period.view, day: target.last >= today ? today : target.first };
}

/** Liest Ansicht und Tag aus der Adresse. Was fehlt oder nicht stimmt, wird zur aktuellen Woche. */
export function parsePeriod(params: Record<string, string | string[] | undefined>, today: string): Period {
  const view = views.find((name) => name === params.ansicht) ?? "woche";
  const day = params.tag;
  const valid = typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && day >= EARLIEST && day <= today
    && !Number.isNaN(toDate(day).getTime()) && toDay(toDate(day)) === day;
  return { view, day: valid ? day : today };
}

export function periodTitle(period: Period): string {
  if (period.view !== "woche") return titles[period.view].format(toDate(period.day));
  const { first, last } = bounds(period);
  return titles.woche.formatRange(toDate(first), toDate(last));
}

/** Alle Plätze des Zeitraums, auch die ohne Wert. */
export function slotsOf(period: Period, timeZone: string): Slot[] {
  const { first, last } = bounds(period);
  if (period.view === "tag") return hoursOf(period.day, timeZone);
  if (period.view === "jahr") {
    return Array.from({ length: 12 }, (_, month) => {
      const date = new Date(toDate(first).setUTCMonth(month));
      return { key: toDay(date).slice(0, 7), label: titles.monat.format(date), tick: monthLetter.format(date), minorTick: month % 3 > 0 };
    });
  }
  const slots: Slot[] = [];
  for (const date = toDate(first); toDay(date) <= last; date.setUTCDate(date.getUTCDate() + 1)) {
    const index = slots.length;
    const axis = period.view === "woche"
      ? { tick: weekday.format(date), minorTick: index % 3 > 0 }
      : index % 7 === 0 ? { tick: `${index + 1}.`, minorTick: index % 14 > 0 } : {};
    slots.push({ key: toDay(date), label: dayAndMonth.format(date), ...axis });
  }
  return slots;
}

/** Echte Stunden statt Uhrzeiten: Bei der Zeitumstellung hat ein Tag 23 oder 25 davon. */
function hoursOf(day: string, timeZone: string): Slot[] {
  // Der Tag beginnt irgendwo auf der Welt frühestens 14 Stunden vor Mitternacht UTC. Nicht überall liegt der Beginn auf einer vollen Stunde.
  let start = toDate(day).getTime() - 14 * HOUR;
  while (localDay(new Date(start), timeZone) < day) start += HOUR / 4;

  const hour = new Intl.DateTimeFormat("de-DE", { timeZone, hour: "numeric", hourCycle: "h23", timeZoneName: "short" });
  const hours: { key: string; hour: number; zone: string }[] = [];
  for (let time = start; localDay(new Date(time), timeZone) === day; time += HOUR) {
    const parts = hour.formatToParts(time);
    const part = (type: string) => parts.find((item) => item.type === type)!.value;
    hours.push({ key: new Date(time).toISOString(), hour: Number(part("hour")), zone: part("timeZoneName") });
  }
  return hours.map(({ key, hour, zone }) => ({
    key,
    label: `${hour}–${hour + 1} Uhr${hours.filter((other) => other.hour === hour).length > 1 ? ` (${zone})` : ""}`,
    ...(hour % 6 === 0 && { tick: hour === 18 ? "18 Uhr" : String(hour), minorTick: hour % 12 > 0 }),
  }));
}
