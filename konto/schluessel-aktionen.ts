"use server";

import { createHash, randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { explain } from "./fehler";
import { getAuthClient, requirePerson } from "./sitzung";
import { answerInTime } from "./supabase";

type Created = { error: string } | { key: string; hash: string };
type Revoked = { error: string } | { hash: string };
type Table = "ingest_keys" | "read_keys";

// Vier eigene Aktionen: Der Browser wählt so nur zwischen ihnen und schickt nie den Namen einer Tabelle.
/** Zum Senden, für den Kurzbefehl. */
export const createKey = async (): Promise<Created> => create("ingest_keys", "ht");
export const revokeKey = async (form: FormData): Promise<Revoked> => revoke("ingest_keys", form);
/** Nur zum Lesen, für ein eigenes Programm. */
export const createReadKey = async (): Promise<Created> => create("read_keys", "hr");
export const revokeReadKey = async (form: FormData): Promise<Revoked> => revoke("read_keys", form);

/** Der Schlüssel geht nur in dieser einen Antwort an den Browser. Gespeichert wird allein die Prüfsumme. */
async function create(table: Table, prefix: string): Promise<Created> {
  const key = `${prefix}_${randomBytes(32).toString("base64url")}`;
  const hash = createHash("sha256").update(key).digest("hex");
  try {
    await requirePerson();
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.from(table).insert({ key_hash: hash })));
    if (error) return explain("Schlüssel", error);
  } catch (error) {
    return explain("Schlüssel", error);
  }
  refresh();
  return { key, hash };
}

async function revoke(table: Table, form: FormData): Promise<Revoked> {
  const hash = String(form.get("key"));
  try {
    await requirePerson();
    const supabase = await getAuthClient();
    const { data, error } = await answerInTime(
      Promise.resolve(supabase.from(table).update({ revoked_at: new Date().toISOString() }).eq("key_hash", hash).is("revoked_at", null).select("key_hash")),
    );
    if (error) return explain("Schlüssel", error);
    if (data.length === 0) return { error: "Der Schlüssel wurde nicht gesperrt. Lade die Seite neu, vielleicht ist er es schon." };
  } catch (error) {
    return explain("Schlüssel", error);
  }
  refresh();
  return { hash };
}
