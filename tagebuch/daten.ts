import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { Entry, Field } from "./eintrag";
import { type Drink, LOOK_BACK } from "./koffein";

const COLUMNS = "id, occurred_at, time_zone, mood, energy, stress, caffeine_mg, alcohol_drinks, breathing_minutes, meditation_minutes, note, custom";

/** Eigene Felder, auch entfernte. Welche Zeilen das sind, entscheidet überall hier die Datenbank anhand der Anmeldung. */
export async function getFields(): Promise<Field[]> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("entry_fields").select("id, name, type, archived_at").order("created_at")));
  if (error) throw new Error(`Felder nicht lesbar: ${error.code}`);
  return data.map(({ id, name, type, archived_at }) => ({ id, name, type, archived: archived_at !== null }));
}

export const PAGE = 20;

/** Die neuesten Einträge zuerst, dazu einer mehr als auf eine Seite passt. Daran ist zu sehen, ob es noch ältere gibt. */
export async function getEntries(page: number): Promise<Entry[]> {
  const supabase = await getAuthClient();
  const start = (page - 1) * PAGE;
  // Die Kennung entscheidet bei gleicher Uhrzeit, sonst könnte ein Eintrag zwischen zwei Seiten verschwinden.
  const query = supabase.from("entries").select(COLUMNS).order("occurred_at", { ascending: false }).order("id", { ascending: false }).range(start, start + PAGE);
  const { data, error } = await answerInTime(Promise.resolve(query));
  if (error) throw new Error(`Einträge nicht lesbar: ${error.code}`);
  return data;
}

/** Koffein aus den letzten 48 Stunden und die Zeitzone des neuesten Eintrags davon. */
export async function getCaffeine(now: Date): Promise<{ drinks: Drink[]; timeZone: string } | null> {
  const supabase = await getAuthClient();
  const since = new Date(now.getTime() - LOOK_BACK).toISOString();
  const query = supabase.from("entries").select("occurred_at, time_zone, caffeine_mg").gte("caffeine_mg", 1).gte("occurred_at", since).order("occurred_at", { ascending: false });
  const { data, error } = await answerInTime(Promise.resolve(query));
  if (error) throw new Error(`Koffein nicht lesbar: ${error.code}`);
  return data[0] ? { drinks: data.map(({ occurred_at, caffeine_mg }) => ({ at: Date.parse(occurred_at), mg: caffeine_mg })), timeZone: data[0].time_zone } : null;
}

export async function getEntry(id: string): Promise<Entry | undefined> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("entries").select(COLUMNS).eq("id", id)));
  if (error) throw new Error(`Eintrag nicht lesbar: ${error.code}`);
  return data[0];
}
