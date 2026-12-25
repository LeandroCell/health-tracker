import "server-only";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";

export { getPublicKey } from "./senden";

/** Uhrzeit und Zeitzone der Erinnerung und die Adressen aller eingeschalteten Geräte der angemeldeten Person. */
export async function getReminder(): Promise<{ time: string | null; zone: string | null; endpoints: string[] }> {
  const supabase = await getAuthClient();
  const [reminder, devices] = await Promise.all([
    answerInTime(Promise.resolve(supabase.from("reminders").select("remind_at, time_zone"))),
    answerInTime(Promise.resolve(supabase.from("push_devices").select("endpoint"))),
  ]);
  if (reminder.error) throw new Error(`Erinnerung nicht lesbar: ${reminder.error.code}`);
  if (devices.error) throw new Error(`Geräte nicht lesbar: ${devices.error.code}`);
  // Die Datenbank liefert „20:00:00“.
  const saved = reminder.data![0] as { remind_at: string; time_zone: string } | undefined;
  return { time: saved?.remind_at.slice(0, 5) ?? null, zone: saved?.time_zone ?? null, endpoints: devices.data!.map(({ endpoint }) => endpoint as string) };
}
