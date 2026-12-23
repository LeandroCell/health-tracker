import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { Entry, Field } from "./eintrag";

const COLUMNS = "id, occurred_at, time_zone, mood, energy, stress, caffeine_mg, alcohol_drinks, note, custom";

/** Eigene Felder, auch entfernte. Welche Zeilen das sind, entscheidet überall hier die Datenbank anhand der Anmeldung. */
export async function getFields(): Promise<Field[]> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("entry_fields").select("id, name, type, archived_at").order("created_at")));
  if (error) throw new Error(`Felder nicht lesbar: ${error.code}`);
  return data.map(({ id, name, type, archived_at }) => ({ id, name, type, archived: archived_at !== null }));
}

/** Die neuesten Einträge zuerst. */
export async function getEntries(limit: number): Promise<Entry[]> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("entries").select(COLUMNS).order("occurred_at", { ascending: false }).limit(limit)));
  if (error) throw new Error(`Einträge nicht lesbar: ${error.code}`);
  return data;
}

export async function getEntry(id: string): Promise<Entry | undefined> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("entries").select(COLUMNS).eq("id", id)));
  if (error) throw new Error(`Eintrag nicht lesbar: ${error.code}`);
  return data[0];
}
