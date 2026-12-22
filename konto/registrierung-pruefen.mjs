// Prüft am laufenden Supabase-Projekt, dass sich niemand Neues registrieren kann, auch nicht an der App vorbei.
// Aufruf: node --env-file=.env.local konto/registrierung-pruefen.mjs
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

function stop(message) {
  console.error(`NICHT SICHER: ${message}`);
  process.exit(1);
}

const response = await call("settings");
if (!response.ok) stop(`Einstellungen nicht lesbar (Antwort ${response.status}).`);
const settings = await response.json();
if (settings.disable_signup !== true) stop("Registrierungen sind offen. Authentication > Sign In / Providers > „Allow new users to sign up“ ausschalten.");
if (settings.external?.anonymous_users) stop("Anonyme Anmeldung ist eingeschaltet.");

const password = randomBytes(24).toString("base64url");
const attempts = {
  "mit Passwort": ["signup", { email: "registrierung-test@example.com", password }],
  "mit Link per E-Mail": ["otp", { email: "registrierung-test@example.com", create_user: true }],
  anonym: ["signup", {}],
};
for (const [name, [path, body]] of Object.entries(attempts)) {
  const { status } = await call(path, body);
  // 429 heißt nur „zu oft versucht“ und beweist keine Sperre.
  if (status < 400 || status === 429 || status >= 500) stop(`Registrierung ${name}: unerwartete Antwort ${status}.`);
  console.log(`Registrierung ${name}: abgelehnt (${status})`);
}
console.log("In Ordnung: Niemand kann sich neu registrieren.");
