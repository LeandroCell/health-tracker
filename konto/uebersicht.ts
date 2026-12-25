import "server-only";
import { getAuthClient } from "./sitzung";
import { answerInTime } from "./supabase";

/** `used` ist der letzte Abruf, den es nur bei Leseschlüsseln gibt. */
export type Key = { hash: string; created: string; used?: string };
export type Transfer = { id: string; received: string; accepted: number; rejected: number };

const time = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" });
const format = (value: string) => `${time.format(new Date(value))} Uhr`;

/** Aktive Schlüssel und die letzten Übertragungen. Welche Zeilen das sind, entscheidet die Datenbank anhand der Anmeldung. */
export async function getOverview(): Promise<{ keys: Key[]; readKeys: Key[]; transfers: Transfer[] }> {
  const supabase = await getAuthClient();
  const [keys, readKeys, transfers] = await Promise.all([
    answerInTime(Promise.resolve(supabase.from("ingest_keys").select("key_hash, created_at").is("revoked_at", null).order("created_at", { ascending: false }))),
    answerInTime(Promise.resolve(supabase.from("read_keys").select("key_hash, created_at, last_read_at").is("revoked_at", null).order("created_at", { ascending: false }))),
    answerInTime(Promise.resolve(supabase.from("sync_runs").select("id, received_at, accepted_count, rejected_count").order("received_at", { ascending: false }).limit(5))),
  ]);
  const error = keys.error ?? readKeys.error ?? transfers.error;
  if (error) throw new Error(`Übersicht nicht lesbar: ${error.code}`);
  return {
    keys: keys.data!.map((row) => ({ hash: row.key_hash, created: format(row.created_at) })),
    readKeys: readKeys.data!.map((row) => ({ hash: row.key_hash, created: format(row.created_at), used: row.last_read_at ? `Zuletzt gelesen am ${format(row.last_read_at)}` : "Noch nie gelesen" })),
    transfers: transfers.data!.map((row) => ({ id: row.id, received: format(row.received_at), accepted: row.accepted_count, rejected: row.rejected_count })),
  };
}
