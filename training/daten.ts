import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { Workout } from "./eingabe";
import type { Body } from "./kalorien";

/** Gewicht, Größe und Alter aus dem Gewicht-Tab. Ohne Gewicht oder bei einer Störung `null`: Trainieren geht auch dann. */
export async function getBody(person: string): Promise<Body | null> {
  try {
    const supabase = await getAuthClient();
    const [entries, profiles] = await Promise.all([
      answerInTime(Promise.resolve(supabase.from("weight_entries").select("weight").eq("person_id", person).order("day", { ascending: false }).limit(1))),
      answerInTime(Promise.resolve(supabase.from("weight_profile").select("height,age").eq("person_id", person))),
    ]);
    if (entries.error || profiles.error) throw entries.error ?? profiles.error;
    const [entry, profile] = [entries.data[0] as { weight: number } | undefined, profiles.data[0] as { height: number; age: number } | undefined];
    return entry ? { weight: entry.weight, height: profile?.height ?? null, age: profile?.age ?? null } : null;
  } catch (error) {
    console.error("Körperdaten fürs Training nicht lesbar:", (error as { code?: string })?.code ?? "keine Antwort");
    return null;
  }
}

/** Die letzten 50 Trainings, das neueste zuerst. Bei einer Störung `null`: Trainieren geht auch dann. */
export async function getWorkouts(): Promise<Workout[] | null> {
  try {
    const supabase = await getAuthClient();
    const { data, error } = await answerInTime(Promise.resolve(
      supabase.from("workouts").select("id, started_at, time_zone, seconds, name, program, goal, kcal, sets").order("started_at", { ascending: false }).limit(50),
    ));
    if (error) throw error;
    return data.map(({ id, started_at, time_zone, seconds, name, program, goal, kcal, sets }) => ({ id, startedAt: new Date(started_at).toISOString(), timeZone: time_zone, seconds, name, program, goal, kcal, sets }));
  } catch (error) {
    console.error("Trainings nicht lesbar:", (error as { code?: string })?.code ?? "keine Antwort");
    return null;
  }
}
