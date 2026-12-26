import { DAYS_BACK, dayAt } from "../../../../empfang/faellig";
import { type Samples, parseSamples, sleepOf } from "../../../../empfang/messungen";
import { type HealthMetric, healthMetrics, hoursOf } from "../../../../empfang/messwerte";
import { splitSegments } from "../../../../empfang/pruefen";
import { isTooFast, saveHours, saveIngest } from "../../../../empfang/speichern";
import { broken, checkKey, fail, readText, reply, unauthorized } from "../../../../empfang/zugang";

/** Nimmt die Messungen an, die `GET /api/ingest/next` unter `read` verlangt hat: den Schlaf und alles aus `healthMetrics`. */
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
    const metric = healthMetrics.find((item) => item.type === type);
    if (metric) return await saveValues(access.keyHash, metric, parsed.data);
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

async function saveValues(keyHash: string, metric: HealthMetric, data: Samples) {
  const { day, timeZone } = data;
  const now = new Date();
  // Verlangt werden nur vergangene Tage. Einer mehr, falls zwischen Frage und Antwort Mitternacht war.
  if (day > dayAt(now, timeZone, 1) || day < dayAt(now, timeZone, DAYS_BACK + 1)) return reply(200, { acceptedCount: 0, rejected: [] });
  const { hours, unknownUnits, unreadable } = hoursOf(metric, data);
  if (unknownUnits.length) {
    const names = unknownUnits.map((unit) => (/^[\p{L}\d%°/·⋅.*()²_ -]{0,20}$/u.test(unit) ? `„${unit}“` : "(unlesbar)"));
    console.error(`Empfang: ${metric.type} mit unbekannter Einheit ${names.join(", ")}`);
  }
  if (unreadable) console.error(`Empfang: ${metric.type} mit ${unreadable} unlesbaren Zahlen`);
  // Ein halber Tag ersetzt keinen ganzen. Nicht als Antwort vermerkt: Kennt der Server die Schreibweise später, fragt er noch einmal.
  if (unknownUnits.length || unreadable) return reply(200, { acceptedCount: 0, rejected: [] });
  if (!(await saveHours(keyHash, timeZone, metric.metric, day, metric.unit, hours))) return unauthorized();
  return reply(200, { acceptedCount: hours.length, rejected: [] });
}
