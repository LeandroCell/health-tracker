import "server-only";
import { createPrivateKey, createPublicKey, sign } from "node:crypto";

/** Wer die App ist, falls der Anbieter ein Problem melden will. Bewusst keine E-Mail, das Repo ist öffentlich. */
const CONTACT = "https://github.com/Leosen03/health-tracker";
/** So viele Sekunden gilt der Ausweis, und so lange versucht der Anbieter höchstens die Zustellung, wenn das Gerät aus ist. */
const LIFETIME = 2 * 60 * 60;

const base64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/** Der Schlüssel, mit dem sich der Server bei den Anbietern ausweist. `null`, solange er nicht eingerichtet ist. */
function readKeys() {
  const secret = process.env.MITTEILUNGEN_SCHLUESSEL;
  if (!secret) return null;
  const privateKey = createPrivateKey({ key: Buffer.from(secret, "base64"), format: "der", type: "pkcs8" });
  const { crv, x, y } = createPublicKey(privateKey).export({ format: "jwk" });
  if (crv !== "P-256") throw new Error("MITTEILUNGEN_SCHLUESSEL passt nicht");
  return { privateKey, publicKey: base64url(Buffer.concat([Buffer.of(4), Buffer.from(x!, "base64url"), Buffer.from(y!, "base64url")])) };
}

/** Der öffentliche Teil. Mit ihm meldet der Browser ein Gerät an, nur unser Server kann es dann erreichen. */
export const getPublicKey = () => readKeys()?.publicKey ?? null;

/**
 * Weckt ein Gerät, ohne Inhalt: Was dort steht, weiß nur die App auf dem Gerät (public/sw.js).
 * „gone“ heißt, dass der Anbieter das Gerät nicht mehr kennt. Der Ausweis folgt RFC 8292.
 */
export async function notify(endpoint: string, seconds = LIFETIME): Promise<"sent" | "gone" | "failed"> {
  const keys = readKeys();
  if (!keys) throw new Error("MITTEILUNGEN_SCHLUESSEL fehlt");
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + LIFETIME, sub: CONTACT };
  const unsigned = `${base64url(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${base64url(JSON.stringify(claims))}`;
  const signature = base64url(sign("sha256", Buffer.from(unsigned), { key: keys.privateKey, dsaEncoding: "ieee-p1363" }));
  try {
    const { ok, status } = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `vapid t=${unsigned}.${signature}, k=${keys.publicKey}`, ttl: String(seconds), urgency: "normal" },
      // Eine Weiterleitung könnte zu einer Adresse führen, die niemand geprüft hat.
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (ok) return "sent";
    if (status === 404 || status === 410) return "gone";
    // Ohne Adresse, sie gehört zu einer Person.
    console.error("Mitteilung: Anbieter antwortet mit", status);
  } catch (error) {
    console.error("Mitteilung:", error instanceof Error ? error.name : "unbekannter Fehler");
  }
  return "failed";
}
