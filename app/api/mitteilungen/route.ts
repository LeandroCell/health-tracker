import { createHash, timingSafeEqual } from "node:crypto";
import { StorageError, callDatabase } from "../../../empfang/speichern";
import { fail, reply, unauthorized } from "../../../empfang/zugang";
import { getPublicKey, notify } from "../../../mitteilungen/senden";

const hash = (text: string) => createHash("sha256").update(text).digest();

/** Vercel ruft das alle 15 Minuten auf (vercel.json) und weist sich mit CRON_SECRET aus. */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) return unauthorized();
  try {
    // Vor der Datenbank, denn dort gilt die Erinnerung danach als verschickt.
    if (!getPublicKey()) return fail(503, "NOT_CONFIGURED", "MITTEILUNGEN_SCHLUESSEL fehlt.");
    const devices = await callDatabase<{ id: string; endpoint: string; seconds: number }[]>("take_due_reminders", {});
    const results = await Promise.all(devices.map(({ endpoint, seconds }) => notify(endpoint, seconds)));
    const gone = devices.filter((_, index) => results[index] === "gone").map(({ id }) => id);
    if (gone.length > 0) await callDatabase("forget_push_devices", { p_ids: gone });
    const count = (wanted: string) => results.filter((result) => result === wanted).length;
    return reply(200, { sent: count("sent"), gone: gone.length, failed: count("failed") });
  } catch (error) {
    console.error("Mitteilungen:", error instanceof StorageError ? error.message : error instanceof Error ? error.name : "unbekannter Fehler");
    return fail(500, "INTERNAL_ERROR", "Serverfehler.");
  }
}
