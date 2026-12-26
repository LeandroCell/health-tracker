import { type DailyMetric, parseIngest, splitMetrics, splitSegments } from "../../../empfang/pruefen";
import { StorageError } from "../../../empfang/speichern";
import { PACKET } from "../../../import/paket";
import { TIME_ZONE } from "../../../import/rechnen";
import { saveImport, saveNights } from "../../../import/speichern";
import { getAuthClient } from "../../../konto/sitzung";
import { answerInTime } from "../../../konto/supabase";

/** So viele Werte erlaubt der Vertrag in einer Übertragung. */
const CONTRACT_LIMIT = 500;

/**
 * Nimmt Tageswerte oder Schlafphasen aus dem Import an, nur mit Anmeldung. Das Cookie schicken Browser von fremden Seiten nicht mit (SameSite).
 * `person` ist das Konto, das beim Öffnen der Seite angemeldet war. Hat es gewechselt, wird nichts gespeichert.
 */
export async function POST(request: Request) {
  try {
    const supabase = await getAuthClient();
    const personId = (await answerInTime(supabase.auth.getClaims())).data?.claims.sub;
    if (!personId) return reply(401, { error: "Nicht angemeldet." });

    const text = await request.text();
    if (text.length > 1_000_000) return reply(413, { error: "Das Paket ist zu groß." });
    let body: { person?: unknown; values?: unknown; segments?: unknown } | null;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400, { error: "Das ist kein gültiges JSON." });
    }
    if (body?.person !== personId) return reply(409, { error: "Ein anderes Konto ist angemeldet." });

    const { values, segments } = body;
    if (segments !== undefined) {
      const parsed = parseIngest({ schemaVersion: 1, source: "apple", timeZone: TIME_ZONE, dailyMetrics: [], sleepSegments: segments });
      if ("error" in parsed || !parsed.data.sleepSegments!.length) return reply(422, { error: "Falsche Form." });
      const { accepted, rejected } = splitSegments(parsed.data, new Date());
      const kept = accepted.length ? await saveNights(personId, accepted) : 0;
      return reply(200, { saved: accepted.length, refused: rejected.length, kept });
    }
    if (!Array.isArray(values) || !values.length || values.length > PACKET) return reply(422, { error: "Falsche Form." });
    const accepted: DailyMetric[] = [];
    for (let start = 0; start < values.length; start += CONTRACT_LIMIT) {
      const parsed = parseIngest({ schemaVersion: 1, source: "apple", timeZone: TIME_ZONE, dailyMetrics: values.slice(start, start + CONTRACT_LIMIT) });
      if ("error" in parsed) return reply(422, { error: "Falsche Form." });
      accepted.push(...splitMetrics(parsed.data, new Date()).accepted);
    }
    // Kommt ein Tag doppelt vor, gilt der letzte Eintrag. Zweimal in einem Paket lehnt die Datenbank ab.
    const unique = [...new Map(accepted.map((value) => [`${value.day} ${value.metric}`, value])).values()];
    if (unique.length) await saveImport(personId, unique);
    return reply(200, { saved: unique.length, refused: values.length - accepted.length });
  } catch (error) {
    // Fremde Fehlertexte können Werte enthalten, deshalb nur ihre Art.
    console.error("Import:", error instanceof StorageError ? error.message : error instanceof Error ? error.name : "unbekannter Fehler");
    return reply(500, { error: "Serverfehler." });
  }
}

const reply = (status: number, body: object) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
