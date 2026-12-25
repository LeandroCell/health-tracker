import { parseIngest, splitMetrics, splitSegments } from "../../../empfang/pruefen";
import { isTooFast, saveIngest } from "../../../empfang/speichern";
import { broken, checkKey, fail, reply, unauthorized } from "../../../empfang/zugang";

const MAX_BYTES = 1_000_000;

export async function POST(request: Request) {
  try {
    return await ingest(request);
  } catch (error) {
    return broken(error);
  }
}

async function ingest(request: Request) {
  const access = await checkKey(request);
  if (!access) return unauthorized();
  const { keyHash, person } = access;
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
  const now = new Date();
  const metrics = splitMetrics(parsed.data, now);
  const segments = splitSegments(parsed.data, now);
  const rejected = [...metrics.rejected, ...segments.rejected];
  const syncRunId = await saveIngest(keyHash, parsed.data.timeZone, metrics.accepted, segments.accepted, rejected.length);
  if (!syncRunId) return unauthorized();
  return reply(200, { syncRunId, acceptedCount: metrics.accepted.length + segments.accepted.length, rejected });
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
