import "server-only";
import { getAuthClient } from "./sitzung";
import { answerInTime } from "./supabase";
import type { Watch } from "./uhr-namen";

/** Die gewählte Uhr der angemeldeten Person. Ohne Auswahl leer, dann bleiben alle Hinweise allgemein. */
export async function getWatch(): Promise<Watch | undefined> {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(supabase.from("settings").select("watch")));
  if (error) throw new Error(`Uhr nicht lesbar: ${error.code}`);
  return data![0]?.watch as Watch | undefined;
}
