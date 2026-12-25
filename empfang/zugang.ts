import "server-only";
import { createHash } from "node:crypto";
import { StorageError, findPerson } from "./speichern";

/** Person und Prüfsumme zum Schlüssel im Kopf der Anfrage, oder null. */
export async function checkKey(request: Request) {
  const key = request.headers.get("authorization")?.match(/^Bearer (ht_[\w-]{43})$/i)?.[1];
  if (!key) return null;
  const keyHash = createHash("sha256").update(key).digest("hex");
  const person = await findPerson(keyHash);
  return person ? { keyHash, person } : null;
}

export const reply = (status: number, body: object) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
export const fail = (status: number, code: string, message: string) => reply(status, { error: { code, message } });
export const unauthorized = () => fail(401, "UNAUTHORIZED", "Schlüssel fehlt oder ist ungültig.");

/** Fremde Fehlertexte können Werte oder den Schlüssel der Datenbank enthalten, deshalb nur ihre Art. */
export function broken(error: unknown) {
  console.error("Empfang:", error instanceof StorageError ? error.message : error instanceof Error ? error.name : "unbekannter Fehler");
  return fail(500, "INTERNAL_ERROR", "Serverfehler. Bitte später noch einmal senden.");
}
