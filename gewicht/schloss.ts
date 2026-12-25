// Verschlüsselt Fotos, bevor sie in die Datenbank gehen. Der Schlüssel liegt nur bei Vercel und in Justins Passwortmanager.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Refused } from "./messung";

export const MAX_BYTES = 2_000_000;

function key() {
  const bytes = Buffer.from(process.env.FOTO_SCHLUESSEL ?? "", "base64");
  if (bytes.length !== 32) throw new Refused("Fotos sind noch nicht eingerichtet. Ohne Foto lässt sich die Messung speichern.", 503);
  return bytes;
}

/**
 * Aufbau: Startwert (12), Prüfwert (16), Inhalt. Die Kennung des Fotos ist mit abgesichert, damit niemand zwei Fotos
 * in der Datenbank vertauschen kann. Die Person gehört nicht dazu: Nach einem Verlust bekommt ein Konto eine neue Kennung.
 */
export function lock(photo: Uint8Array, id: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(id));
  const body = Buffer.concat([cipher.update(photo), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function unlock(content: string, id: string) {
  const bytes = Buffer.from(content, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(id)).setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
}

type Photo = { id: string; content: string };

/** Für „Daten herunterladen“: Fotos als lesbares JPEG in Base64. Was sich nicht öffnen lässt, bleibt verschlüsselt. */
export const unlockAll = <T extends Photo>(photos: T[]) => photos.map((photo) => {
  try {
    return { ...photo, content: unlock(photo.content, photo.id).toString("base64") };
  } catch {
    return { ...photo, encrypted: true };
  }
});
