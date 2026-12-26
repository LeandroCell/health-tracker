"use server";

import { refresh } from "next/cache";
import { explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { isId } from "../tagebuch/eintrag";
import { parseWorkout } from "./eingabe";

/** So meldet Postgres eine Kennung, die es schon gibt: Dasselbe Training kam ein zweites Mal. */
const DUPLICATE = "23505";
const REFUSED = "Dieses Training lässt sich nicht speichern.";

/** `final` heißt: Noch einmal senden hilft nicht. */
type Result = { error: string; final?: true } | { done: true };

/** Die Warteschlange sendet von selbst. Deshalb schreibt sie nur in das Konto, in dem trainiert wurde. */
export async function saveWorkout(owner: string, draft: unknown): Promise<Result> {
  try {
    if ((await requirePerson()).id !== owner) return { error: "Hier ist inzwischen ein anderes Konto angemeldet." };
    const parsed = parseWorkout(draft, new Date());
    if ("error" in parsed) return { error: parsed.error, final: true };
    const { id, startedAt, timeZone, ...rest } = parsed.workout;
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.from("workouts").insert({ id, started_at: startedAt, time_zone: timeZone, ...rest })));
    if (error?.code === DUPLICATE) {
      // Eigene Trainings findet die Abfrage, fremde nicht.
      const own = await answerInTime(Promise.resolve(supabase.from("workouts").select("id").eq("id", id)));
      if (own.error) return explain("Training", own.error);
      if (own.data.length === 0) return { error: REFUSED, final: true };
    } else if (error) return explain("Training", error);
  } catch (error) {
    return explain("Training", error);
  }
  refresh();
  return { done: true };
}

/** Ein Training, das es nicht mehr gibt, ist auch gelöscht. */
export async function deleteWorkout(id: unknown): Promise<Result> {
  try {
    await requirePerson();
    if (!isId(id)) return { error: "Dieses Training gibt es nicht mehr." };
    const supabase = await getAuthClient();
    const { error } = await answerInTime(Promise.resolve(supabase.from("workouts").delete().eq("id", id).select("id")));
    if (error) return explain("Training", error);
  } catch (error) {
    return explain("Training", error);
  }
  refresh();
  return { done: true };
}
