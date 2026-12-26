import "server-only";
import { type Period, bounds } from "../diagramme/zeitraum";
import { type DayValue, shiftDay } from "../heute/rechnen";
import { pick } from "../heute/werte";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { type PhaseNight, phaseNights } from "./phasen";

/** Das Schlafkonto blickt am weitesten zurück: 37 Tage, aus höchstens drei Quellen. */
const ENOUGH = 38 * 3;

async function read(period?: Period): Promise<DayValue[]> {
  const supabase = await getAuthClient();
  const nights = supabase.from("daily_metrics").select("day, metric, source, value").eq("metric", "sleep_minutes").order("day", { ascending: false });
  const { data, error } = await answerInTime(Promise.resolve(
    period ? nights.gte("day", bounds(period).first).lte("day", bounds(period).last) : nights.limit(ENOUGH),
  ));
  if (error) throw new Error(`Schlaf nicht lesbar: ${error.code}`);
  return pick(data, "sleep_minutes");
}

/** Die neuesten Nächte der angemeldeten Person. */
export const getLatestNights = () => read();
export const getNightsIn = (period: Period) => read(period);

/** Supabase gibt höchstens 1000 Zeilen auf einmal heraus. Fünf Wochen mit 30 bis 60 Phasen je Nacht passen in drei Seiten. */
const PAGE = 1000;
const PAGES = 3;
/** Ein Jahr hat 11 bis 22 Seiten. So viele kommen gleichzeitig. */
const YEAR_PAGES = 6;

/** Seiten von `from` an, die neuesten Phasen zuerst. */
async function readPhases(from: number, count: number, period?: Period) {
  const supabase = await getAuthClient();
  const pages = await Promise.all(Array.from({ length: count }, (_, index) => {
    const all = supabase.from("sleep_segments").select("start_at, end_at, phase, source, time_zone");
    // Eine Nacht beginnt am Vorabend.
    const some = period ? all.gte("start_at", `${shiftDay(bounds(period).first, -1)}T00:00:00Z`).lte("start_at", `${bounds(period).last}T23:59:59Z`) : all;
    return answerInTime(Promise.resolve(some.order("start_at", { ascending: false }).order("phase").range(from + index * PAGE, from + (index + 1) * PAGE - 1)));
  }));
  return pages.flatMap(({ data, error }) => {
    if (error) throw new Error(`Schlafphasen nicht lesbar: ${error.code}`);
    return data;
  });
}

/** Die neuesten Nächte mit Phasen, die älteste zuerst. */
export async function getPhaseNights(): Promise<Map<string, PhaseNight>> {
  const rows = await readPhases(0, PAGES);
  const nights = phaseNights(rows);
  // Die älteste Nacht kann abgeschnitten sein.
  if (rows.length === PAGE * PAGES) nights.delete(nights.keys().next().value!);
  return nights;
}

/** Alle Nächte mit Phasen in einem Zeitraum. */
export async function getPhasesIn(period: Period): Promise<Map<string, PhaseNight>> {
  const count = { jahr: YEAR_PAGES, monat: PAGES, woche: PAGES, tag: 1 }[period.view];
  const rows = await readPhases(0, count, period);
  while (rows.length && rows.length % (PAGE * count) === 0) {
    const more = await readPhases(rows.length, count, period);
    if (!more.length) break;
    rows.push(...more);
  }
  return phaseNights(rows);
}
