import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { Habit } from "./rechnen";

type Row = { id: string; name: string; symbol: string; weekly_goal: number; archived_at: string | null; days: string[] };

/** Alle eigenen Gewohnheiten mit ihren Haken, auch beendete, die älteste zuerst. Wessen das sind, entscheidet die Datenbank. */
export async function getHabits(): Promise<Habit[]> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.rpc("my_habits")));
  if (error) throw new Error(`Gewohnheiten nicht lesbar: ${error.code}`);
  return (data as Row[]).map(({ id, name, symbol, weekly_goal, archived_at, days }) => ({ id, name, symbol, goal: weekly_goal, days, archived: archived_at !== null }));
}
