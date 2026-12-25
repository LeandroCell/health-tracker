import "server-only";
import { type Period, bounds } from "../diagramme/zeitraum";
import type { DayValue } from "../heute/rechnen";
import { pick } from "../heute/werte";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";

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
