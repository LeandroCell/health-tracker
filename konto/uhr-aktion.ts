"use server";

import { refresh } from "next/cache";
import { explain } from "./fehler";
import { getAuthClient, requirePerson } from "./sitzung";
import { answerInTime } from "./supabase";
import { type Watch, watches } from "./uhr-namen";

const DUPLICATE = "23505";

/** Gibt nur im Fehlerfall etwas zurück. Der Wert kommt aus dem Browser, deshalb die Prüfung. */
export async function saveWatch(watch: Watch): Promise<{ error: string } | undefined> {
  try {
    const { id } = await requirePerson();
    if (!Object.keys(watches).includes(watch)) throw new Error("Unbekannte Uhr");
    const supabase = await getAuthClient();
    const change = () => answerInTime(Promise.resolve(supabase.from("settings").update({ watch }).eq("person_id", id).select("watch")));
    const changed = await change();
    if (changed.error) return explain("Uhr", changed.error);
    if (changed.data!.length === 0) {
      let { error } = await answerInTime(Promise.resolve(supabase.from("settings").insert({ watch })));
      // Zwei Geräte haben gleichzeitig zum ersten Mal gewählt.
      if (error?.code === DUPLICATE) ({ error } = await change());
      if (error) return explain("Uhr", error);
    }
  } catch (error) {
    return explain("Uhr", error);
  }
  refresh();
}
