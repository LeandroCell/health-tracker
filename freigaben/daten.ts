import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { StoredValue } from "../heute/werte";
import { type Shareable, shareable } from "./messwerte";

/** Was die angemeldete Person freigegeben hat. Fremde Freigaben zeigt die Datenbank hier nicht. */
export async function getShares(): Promise<Shareable[]> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("shares").select("metric").order("metric")));
  if (error) throw new Error(`Freigaben nicht lesbar: ${error.code}`);
  return data.map(({ metric }) => metric as Shareable);
}

/** Eigene und freigegebene fremde Tageswerte im selben Zeitraum. Fremdes gibt die Datenbank nur in shared_values() heraus, geprüft bei jedem Aufruf. */
export async function getBothSides(from: string, to: string): Promise<{ mine: StoredValue[]; theirs: StoredValue[] }> {
  const supabase = await getAuthClient();
  const [own, shared] = await Promise.all([
    answerInTime(Promise.resolve(supabase.from("daily_metrics").select("day, metric, source, value").in("metric", Object.keys(shareable)).gte("day", from).lte("day", to).order("day"))),
    answerInTime(Promise.resolve(supabase.rpc("shared_values", { p_from: from, p_to: to }))),
  ]);
  if (own.error) throw new Error(`Werte nicht lesbar: ${own.error.code}`);
  if (shared.error) throw new Error(`Freigegebene Werte nicht lesbar: ${shared.error.code}`);
  const values = shared.data as (StoredValue & { person: string })[];
  // Heute gibt es genau ein anderes Konto. Kämen weitere dazu, dürften sich ihre Werte nicht vermischen.
  return { mine: own.data, theirs: values.filter(({ person }) => person === values[0]!.person) };
}
