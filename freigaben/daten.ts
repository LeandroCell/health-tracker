import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { Shareable } from "./messwerte";

/** Was die angemeldete Person freigegeben hat. Fremde Freigaben zeigt die Datenbank hier nicht. */
export async function getShares(): Promise<Shareable[]> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("shares").select("metric").order("metric")));
  if (error) throw new Error(`Freigaben nicht lesbar: ${error.code}`);
  return data.map(({ metric }) => metric as Shareable);
}
