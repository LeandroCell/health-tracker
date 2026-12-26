"use server";

import { refresh } from "next/cache";
import { explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { isShareable } from "./messwerte";

const DUPLICATE = "23505";

/** Auch nach einem Fehler kann die Freigabe gespeichert sein, etwa wenn nur die Antwort zu spät kam. */
const UNCLEAR = { error: "Das hat nicht geklappt. Lade die Seite neu und sieh nach, was freigegeben ist." };

/** Gibt nur im Fehlerfall etwas zurück. Beide Angaben kommen aus dem Browser, deshalb die Prüfung. */
export async function setShare(metric: string, on: boolean): Promise<{ error: string } | undefined> {
  try {
    const { id } = await requirePerson();
    if (!isShareable(metric) || typeof on !== "boolean") throw new Error("Unbekannter Messwert");
    const shares = (await getAuthClient()).from("shares");
    const { error } = await answerInTime(Promise.resolve(on ? shares.insert({ metric }) : shares.delete().eq("person_id", id).eq("metric", metric).select("metric")));
    // Schon freigegeben, etwa auf einem anderen Gerät: Das Ziel ist erreicht.
    if (error && !(on && error.code === DUPLICATE)) throw error;
  } catch (error) {
    explain("Freigabe", error); // Protokolliert den Fehler und gibt Weiterleitungen weiter.
    refresh();
    return UNCLEAR;
  }
  refresh();
}
