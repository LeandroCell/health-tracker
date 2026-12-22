import "server-only";
import { getAuthClient } from "./sitzung";
import { answerInTime } from "./supabase";

export type Key = { hash: string; created: string };
export type Transfer = { id: string; received: string; accepted: number; rejected: number };

const time = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" });
const format = (value: string) => `${time.format(new Date(value))} Uhr`;

/** Aktive Schlüssel und die letzten Übertragungen. Welche Zeilen das sind, entscheidet die Datenbank anhand der Anmeldung. */
export async function getOverview(): Promise<{ keys: Key[]; transfers: Transfer[] }> {
  const supabase = await getAuthClient();
  const [keys, transfers] = await Promise.all([
    answerInTime(Promise.resolve(supabase.from("ingest_keys").select("key_hash, created_at").is("revoked_at", null).order("created_at", { ascending: false }))),
    answerInTime(Promise.resolve(supabase.from("sync_runs").select("id, received_at, accepted_count, rejected_count").order("received_at", { ascending: false }).limit(5))),
  ]);
  const error = keys.error ?? transfers.error;
  if (error) throw new Error(`Übersicht nicht lesbar: ${error.code}`);
  return {
    keys: keys.data!.map((row) => ({ hash: row.key_hash, created: format(row.created_at) })),
    transfers: transfers.data!.map((row) => ({ id: row.id, received: format(row.received_at), accepted: row.accepted_count, rejected: row.rejected_count })),
  };
}
