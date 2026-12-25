import { parseSamples, sleepOf } from "../../../../empfang/messungen";
import { splitSegments } from "../../../../empfang/pruefen";
import { isTooFast, saveIngest } from "../../../../empfang/speichern";
import { broken, checkKey, fail, readText, reply, unauthorized } from "../../../../empfang/zugang";

/** Nimmt die Messungen an, die `GET /api/ingest/next` unter `read` verlangt hat. Gespeichert wird bisher nur der Schlaf. */
export async function POST(request: Request) {
  try {
    const access = await checkKey(request);
    if (!access) return unauthorized();
    if (await isTooFast(access.person)) return fail(429, "RATE_LIMITED", "Zu viele Übertragungen. Bitte in zehn Minuten noch einmal senden.");
    const text = await readText(request);
    if (text === null) return fail(413, "PAYLOAD_TOO_LARGE", "Das Paket ist zu groß.");
    const parsed = parseSamples(text);
    if ("error" in parsed) return fail(422, "VALIDATION_ERROR", parsed.error);

    const { type, timeZone } = parsed.data;
    const sleepSegments = type === "Sleep" ? sleepOf(parsed.data) : [];
    // Nichts zu speichern ist kein Fehler: keine Messung an dem Tag, oder ein Wert, für den es noch keine Tabelle gibt.
    if (!sleepSegments.length) return reply(200, { acceptedCount: 0, rejected: [] });
    const { accepted, rejected } = splitSegments({ timeZone, dailyMetrics: [], sleepSegments }, new Date());
    if (!(await saveIngest(access.keyHash, timeZone, [], accepted, rejected.length))) return unauthorized();
    return reply(200, { acceptedCount: accepted.length, rejected });
  } catch (error) {
    return broken(error);
  }
}
