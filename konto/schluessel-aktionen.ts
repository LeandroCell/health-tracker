"use server";

import { createHash, randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { explain } from "./fehler";
import { getAuthClient, requirePerson } from "./sitzung";
import { answerInTime } from "./supabase";

/** Der Schlüssel geht nur in dieser einen Antwort an den Browser. Gespeichert wird allein die Prüfsumme. */
export async function createKey(): Promise<{ error: string } | { key: string; hash: string }> {
  const key = `ht_${randomBytes(32).toString("base64url")}`;
  const hash = createHash("sha256").update(key).digest("hex");
  try {
    await requirePerson();
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.from("ingest_keys").insert({ key_hash: hash })));
    if (error) return explain("Schlüssel", error);
  } catch (error) {
    return explain("Schlüssel", error);
  }
  refresh();
  return { key, hash };
}

export async function revokeKey(form: FormData): Promise<{ error: string } | { hash: string }> {
  const hash = String(form.get("key"));
  try {
    await requirePerson();
    const supabase = await getAuthClient();
    const { data, error } = await answerInTime(
      Promise.resolve(supabase.from("ingest_keys").update({ revoked_at: new Date().toISOString() }).eq("key_hash", hash).is("revoked_at", null).select("key_hash")),
    );
    if (error) return explain("Schlüssel", error);
    if (data.length === 0) return { error: "Der Schlüssel wurde nicht gesperrt. Lade die Seite neu, vielleicht ist er es schon." };
  } catch (error) {
    return explain("Schlüssel", error);
  }
  refresh();
  return { hash };
}
