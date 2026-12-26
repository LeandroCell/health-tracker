import "server-only";
import { type Period, bounds } from "../diagramme/zeitraum";
import type { DayValue } from "../heute/rechnen";
import { pick } from "../heute/werte";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";

/** 31 Tage aus höchstens drei Quellen. */
const ENOUGH = 31 * 3;

export type Heart = { pulse: DayValue[]; apple: DayValue[]; garmin: DayValue[] };

/** Je Messwert eine Abfrage, denn Supabase gibt höchstens 1000 Zeilen auf einmal heraus. */
async function readMetric(metric: string, period?: Period): Promise<DayValue[]> {
  const supabase = await getAuthClient();
  const rows = supabase.from("daily_metrics").select("day, metric, source, value").eq("metric", metric).order("day", { ascending: false });
  const { data, error } = await answerInTime(Promise.resolve(
    period ? rows.gte("day", bounds(period).first).lte("day", bounds(period).last) : rows.limit(ENOUGH),
  ));
  if (error) throw new Error(`Herzwerte nicht lesbar: ${error.code}`);
  return pick(data, metric);
}

async function read(period?: Period): Promise<Heart> {
  const [pulse, apple, garmin] = await Promise.all(["resting_hr", "hrv_sdnn", "hrv_garmin"].map((metric) => readMetric(metric, period)));
  return { pulse: pulse!, apple: apple!, garmin: garmin! };
}

/** Die neuesten Werte der angemeldeten Person. */
export const getLatestHeart = () => read();
export const getHeartIn = (period: Period) => read(period);
