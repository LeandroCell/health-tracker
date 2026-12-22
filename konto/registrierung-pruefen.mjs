// Prüft am laufenden Supabase-Projekt, dass sich niemand Neues registrieren kann, auch nicht an der App vorbei.
// Aufruf: siehe docs/anmeldung-einrichten.md, Schritt 4
// Legt nichts an: Die echte Probe läuft nur, wenn die Sperre laut Einstellungen schon aktiv ist.
import { randomBytes } from "node:crypto";

const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: apikey } = process.env;
if (!url || !apikey) throw new Error("SUPABASE_URL oder SUPABASE_PUBLISHABLE_KEY fehlt");

const call = (path, body) =>
  fetch(`${url}/auth/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { apikey, "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });

function stop(message, kind = "NICHT SICHER") {
  console.error(`${kind}: ${message}`);
  process.exit(1);
}

console.log(`Geprüft wird ${url}`);
const response = await call("settings");
if (!response.ok) stop(`Einstellungen nicht lesbar (Antwort ${response.status}).`, "NICHT PRÜFBAR");
const settings = await response.json();
if (settings.disable_signup !== true) stop("Registrierungen sind offen. Authentication > Sign In / Providers > „Allow new users to sign up“ ausschalten.");
if (settings.external?.anonymous_users) stop("Anonyme Anmeldung ist eingeschaltet.");

const password = randomBytes(24).toString("base64url");
const attempts = {
  "mit Passwort": ["signup", { email: "registrierung-test@example.com", password }],
  "mit Link per E-Mail": ["otp", { email: "registrierung-test@example.com", create_user: true }],
  anonym: ["signup", {}],
};
// Nur diese Gründe beweisen die Sperre. Andere, etwa ein zu schwaches Passwort, täten es nicht.
const LOCKED = ["signup_disabled", "anonymous_provider_disabled", "email_provider_disabled"];
for (const [name, [path, body]] of Object.entries(attempts)) {
  const answer = await call(path, body);
  const { error_code: code } = await answer.json().catch(() => ({}));
  if (answer.status === 429) stop(`Registrierung ${name}: zu viele Versuche. In einer Stunde noch einmal starten.`, "NICHT PRÜFBAR");
  if (answer.ok || !LOCKED.includes(code)) stop(`Registrierung ${name}: unerwartete Antwort ${answer.status} (${code ?? "ohne Grund"}).`);
  console.log(`Registrierung ${name}: gesperrt (${code})`);
}
console.log("In Ordnung: Bei diesem Projekt kann sich niemand neu registrieren.");
