"use server";

import { refresh } from "next/cache";
import { FAILED, explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { notify } from "./senden";

const DUPLICATE = "23505";
const UNKNOWN_DEVICE = "Dieses Gerät ist für die Erinnerung nicht mehr angemeldet. Schalte sie neu ein.";

type Client = Awaited<ReturnType<typeof getAuthClient>>;
type Result = Promise<{ error: string } | undefined>;

// Alle Werte kommen aus dem Browser, deshalb die Prüfungen.
function checkTime(time: unknown, timeZone: unknown) {
  if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || time > "23:30") throw new Error("Ungültige Uhrzeit");
  if (typeof timeZone !== "string" || timeZone.length === 0 || timeZone.length > 64) throw new Error("Ungültige Zeitzone");
  new Intl.DateTimeFormat("de", { timeZone }); // Wirft bei einer unbekannten Zeitzone.
}

/** Die Anbieter prüft die Datenbank. */
function checkEndpoint(endpoint: unknown): asserts endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > 1000) throw new Error("Ungültige Adresse");
}

async function saveReminder(supabase: Client, person: string, time: string, timeZone: string) {
  const values = { remind_at: time, time_zone: timeZone };
  const change = () => answerInTime(Promise.resolve(supabase.from("reminders").update(values).eq("person_id", person).select("remind_at")));
  const changed = await change();
  if (changed.error || changed.data!.length > 0) return changed.error;
  let { error } = await answerInTime(Promise.resolve(supabase.from("reminders").insert(values)));
  // Zwei Geräte haben gleichzeitig zum ersten Mal eingeschaltet.
  if (error?.code === DUPLICATE) ({ error } = await change());
  return error;
}

const findDevice = (supabase: Client, endpoint: string) => answerInTime(Promise.resolve(supabase.from("push_devices").select("endpoint").eq("endpoint", endpoint)));
const removeDevice = (supabase: Client, endpoint: string) => answerInTime(Promise.resolve(supabase.from("push_devices").delete().eq("endpoint", endpoint).select("endpoint")));

/** Erst die Uhrzeit, dann das Gerät: Eine Uhrzeit ohne Gerät löst nie etwas aus. */
export async function turnOn({ endpoint, time, timeZone }: { endpoint: string; time: string; timeZone: string }): Result {
  try {
    const { id } = await requirePerson();
    checkEndpoint(endpoint);
    checkTime(time, timeZone);
    const supabase = await getAuthClient();
    const error = await saveReminder(supabase, id, time, timeZone);
    if (error) return explain("Erinnerung", error);
    const added = await answerInTime(Promise.resolve(supabase.from("push_devices").insert({ endpoint })));
    if (added.error?.code === DUPLICATE) {
      // Doppelt gesendet ist in Ordnung. Fremde Geräte sieht die Abfrage nicht.
      const own = await findDevice(supabase, endpoint);
      if (own.error) return explain("Erinnerung", own.error);
      if (own.data!.length === 0) return { error: "Dieses Gerät ist noch bei einem anderen Konto angemeldet. Schalte die Erinnerung dort aus und versuch es noch einmal." };
    } else if (added.error) return explain("Erinnerung", added.error);
  } catch (error) {
    return explain("Erinnerung", error);
  }
  refresh();
}

export async function saveTime({ time, timeZone }: { time: string; timeZone: string }): Result {
  try {
    const { id } = await requirePerson();
    checkTime(time, timeZone);
    const error = await saveReminder(await getAuthClient(), id, time, timeZone);
    if (error) return explain("Erinnerung", error);
  } catch (error) {
    return explain("Erinnerung", error);
  }
  refresh();
}

/** Mit dem letzten Gerät verschwindet auch die Uhrzeit. */
export async function turnOff({ endpoint }: { endpoint: string }): Result {
  try {
    const { id } = await requirePerson();
    checkEndpoint(endpoint);
    const supabase = await getAuthClient();
    const removed = await removeDevice(supabase, endpoint);
    if (removed.error) return explain("Erinnerung", removed.error);
    const left = await answerInTime(Promise.resolve(supabase.from("push_devices").select("endpoint").limit(1)));
    if (left.error) return explain("Erinnerung", left.error);
    if (left.data!.length === 0) {
      const { error } = await answerInTime(Promise.resolve(supabase.from("reminders").delete().eq("person_id", id).select("remind_at")));
      if (error) return explain("Erinnerung", error);
    }
  } catch (error) {
    return explain("Erinnerung", error);
  }
  refresh();
}

/** Nur an ein eigenes, gespeichertes Gerät. Sonst ließe sich jede beliebige Adresse aufrufen. */
export async function sendTest({ endpoint }: { endpoint: string }): Result {
  try {
    await requirePerson();
    checkEndpoint(endpoint);
    const supabase = await getAuthClient();
    const found = await findDevice(supabase, endpoint);
    if (found.error) return explain("Testmitteilung", found.error);
    const device = found.data![0]?.endpoint as string | undefined;
    if (!device) {
      refresh();
      return { error: UNKNOWN_DEVICE };
    }
    const result = await notify(device);
    if (result === "failed") return { error: FAILED };
    if (result === "gone") {
      const { error } = await removeDevice(supabase, device);
      if (error) return explain("Testmitteilung", error);
      refresh();
      return { error: UNKNOWN_DEVICE };
    }
  } catch (error) {
    return explain("Testmitteilung", error);
  }
}
