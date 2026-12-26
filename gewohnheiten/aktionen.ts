"use server";

import { refresh } from "next/cache";
import { explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { isId } from "../tagebuch/eintrag";
import { getHabits } from "./daten";
import { type Check, type HabitDraft, MAX_HABITS, TRAINING, parseCheck, parseHabit } from "./eingabe";

const GONE = "Diese Gewohnheit gibt es nicht mehr.";
const FULL = `Mehr als ${MAX_HABITS} laufende Gewohnheiten gehen nicht. Beende zuerst eine.`;
/** So meldet Postgres, dass es die Zeile schon gibt: Dieselbe Eingabe kam ein zweites Mal. */
const DUPLICATE = "23505";
/** Und so, dass es die Gewohnheit zum Haken nicht gibt, etwa weil sie auf einem anderen Gerät gelöscht wurde. */
const MISSING = "23503";

type Result = { error: string } | { done: true };
type Client = Awaited<ReturnType<typeof getAuthClient>>;

/** Erledigt etwas mit der Anmeldung der Person. `work` gibt zurück, was dagegen spricht. */
async function attempt(work: (supabase: Client) => Promise<string | undefined>): Promise<Result> {
  let error: string | undefined;
  try {
    await requirePerson();
    error = await work(await getAuthClient());
  } catch (problem) {
    return explain("Gewohnheiten", problem);
  }
  // Auch nach einer Absage: Dann stimmt meist nicht mehr, was auf dem Bildschirm steht.
  refresh();
  return error ? { error } : { done: true };
}

/** Legt an oder ändert. Mit derselben Kennung noch einmal geschickt, entsteht nichts doppelt. */
export async function saveHabit(draft: HabitDraft, isNew: boolean): Promise<Result> {
  const parsed = parseHabit(draft);
  if ("error" in parsed) return parsed;
  const { id, ...values } = parsed.habit;
  return attempt(async (supabase) => {
    const habits = await getHabits();
    if (!habits.some((habit) => habit.id === id)) {
      if (!isNew) return GONE;
      if (habits.filter(({ archived }) => !archived).length >= MAX_HABITS) return FULL;
      const { error } = await answerInTime(Promise.resolve(supabase.from("habits").insert({ id, ...values })));
      if (!error) return;
      if (error.code !== DUPLICATE) throw error;
    }
    return change(supabase, id, values);
  });
}

/** Schickt immer den gewünschten Stand, nie „umschalten“. So ist nach mehrfachem Tippen der letzte Stand der richtige. */
export async function setCheck(input: Check & { timeZone: string }): Promise<Result> {
  const parsed = parseCheck(input, new Date());
  if ("error" in parsed) return parsed;
  const { habitId, day, done } = parsed;
  return attempt(async (supabase) => {
    const checks = supabase.from("habit_checks");
    const { error } = await answerInTime(Promise.resolve(done ? checks.insert({ habit_id: habitId, day }) : checks.delete().eq("habit_id", habitId).eq("day", day).select("day")));
    if (error?.code === MISSING) return GONE;
    if (error && error.code !== DUPLICATE) throw error;
  });
}

/** Hakt nach einem Training alle laufenden Gewohnheiten mit der Hantel ab und gibt ihre Namen zurück. Zweimal geschickt, bleibt es ein Haken. */
export async function checkTraining(day: string, timeZone: string): Promise<{ error: string } | { names: string[] }> {
  let names: string[] = [];
  const result = await attempt(async (supabase) => {
    const habits = (await getHabits()).filter(({ symbol, archived }) => symbol === TRAINING && !archived);
    for (const { id } of habits) {
      const parsed = parseCheck({ habitId: id, day, done: true, timeZone }, new Date());
      if ("error" in parsed) return parsed.error;
      const { error } = await answerInTime(Promise.resolve(supabase.from("habit_checks").insert({ habit_id: id, day })));
      if (error && error.code !== DUPLICATE && error.code !== MISSING) throw error;
    }
    names = habits.map(({ name }) => name);
  });
  return "error" in result ? result : { names };
}

/** Beendet eine Gewohnheit oder holt sie zurück. Die Haken bleiben. */
export async function setArchived(id: string, archived: boolean): Promise<Result> {
  if (!isId(id)) return { error: GONE };
  return attempt(async (supabase) => {
    if (!archived && (await getHabits()).filter((habit) => !habit.archived && habit.id !== id).length >= MAX_HABITS) return FULL;
    return change(supabase, id, { archived_at: archived ? new Date().toISOString() : null });
  });
}

/** Löscht die Gewohnheit und mit ihr alle Haken. Ist sie schon weg, ist das Ziel auch erreicht. */
export async function deleteHabit(id: string): Promise<Result> {
  if (!isId(id)) return { error: GONE };
  return attempt(async (supabase) => {
    const { error } = await answerInTime(Promise.resolve(supabase.from("habits").delete().eq("id", id).select("id")));
    if (error) throw error;
  });
}

async function change(supabase: Client, id: string, values: object): Promise<string | undefined> {
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("habits").update(values).eq("id", id).select("id")));
  if (error) throw error;
  if (data.length === 0) return GONE;
}
