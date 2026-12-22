"use server";

import { revalidatePath } from "next/cache";
import { explain } from "./fehler";
import { getAuthClient, requirePerson } from "./sitzung";

/** Löscht alle Daten der angemeldeten Person. Das Wort prüft der Server, so wirkt kein versehentlicher Tipp. */
export async function deleteData(_: unknown, form: FormData): Promise<{ error: string } | { done: true }> {
  try {
    await requirePerson();
    const word = form.get("word");
    if (typeof word !== "string" || word.normalize("NFC").trim().toLowerCase() !== "löschen") return { error: "Tippe zur Bestätigung das Wort „löschen“ ein." };
    const supabase = await getAuthClient();
    const { error } = await supabase.rpc("delete_my_data");
    if (error) return explain("Löschen", error);
  } catch (error) {
    return explain("Löschen", error);
  }
  revalidatePath("/konto");
  return { done: true };
}
