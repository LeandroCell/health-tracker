// Erzeugt einen Schlüssel für den Kurzbefehl. Aufruf: node supabase/neuer-schluessel.mjs [Person-Kennung]
// Ohne Kennung entsteht eine neue Person. In die Datenbank kommt nur die Prüfsumme.
import { createHash, randomBytes, randomUUID } from "node:crypto";

const person = process.argv[2] ?? randomUUID();
if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(person)) throw new Error("Die Person-Kennung hat nicht die Form einer UUID.");
const key = `ht_${randomBytes(32).toString("base64url")}`;
const hash = createHash("sha256").update(key).digest("hex");

console.log(`GEHEIM, nur in den Kurzbefehl und den Passwortmanager:\n${key}\n`);
console.log(`Nicht geheim, im SQL Editor von Supabase ausführen:\ninsert into public.ingest_keys (key_hash, person_id) values ('${hash}', '${person}');`);
