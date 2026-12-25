import { createHash } from "node:crypto";
import { parseIngest, splitMetrics } from "../../../empfang/pruefen";
import { StorageError, findPerson, isTooFast, saveIngest } from "../../../empfang/speichern";

const MAX_BYTES = 1_000_000;

export async function POST(request: Request) {
  try {
    return await ingest(request);
  } catch (error) {
    // Fremde Fehlertexte können Werte oder den Schlüssel der Datenbank enthalten, deshalb nur ihre Art.
    console.error("Empfang:", error instanceof StorageError ? error.message : error instanceof Error ? error.name : "unbekannter Fehler");
    return fail(500, "INTERNAL_ERROR", "Serverfehler. Bitte später noch einmal senden.");
  }
}

async function ingest(request: Request) {
  const key = request.headers.get("authorization")?.match(/^Bearer (ht_[\w-]{43})$/i)?.[1];
  const keyHash = key && createHash("sha256").update(key).digest("hex");
  const person = keyHash && (await findPerson(keyHash));
  if (!person) return unauthorized();
  if (await isTooFast(person)) return fail(429, "RATE_LIMITED", "Zu viele Übertragungen. Bitte in zehn Minuten noch einmal senden.");

  const text = await readText(request);
  if (text === null) return fail(413, "PAYLOAD_TOO_LARGE", "Das Paket ist zu groß.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "INVALID_JSON", "Das ist kein gültiges JSON.");
  }

  const parsed = parseIngest(body);
  if ("error" in parsed) return fail(422, "VALIDATION_ERROR", parsed.error);
  const { accepted, rejected } = splitMetrics(parsed.data, new Date());
  const syncRunId = await saveIngest(keyHash, parsed.data.timeZone, accepted, rejected.length);
  if (!syncRunId) return unauthorized();
  return reply(200, { syncRunId, acceptedCount: accepted.length, rejected });
}

/** Liest höchstens MAX_BYTES. Die Größenangabe im Kopf der Anfrage kann fehlen oder falsch sein. */
async function readText(request: Request) {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

const unauthorized = () => fail(401, "UNAUTHORIZED", "Schlüssel fehlt oder ist ungültig.");
const fail = (status: number, code: string, message: string) => reply(status, { error: { code, message } });
const reply = (status: number, body: object) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
