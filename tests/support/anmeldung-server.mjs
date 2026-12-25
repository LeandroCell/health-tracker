// Nachbau von Supabase für die Browsertests, nur im Arbeitsspeicher: Anmeldung und Datenbank mit den echten Zugriffsregeln.
// Konten entstehen beim ersten Anmelden, das Passwort ist für alle gleich.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { addHabits, createDatabase, restAs, supabaseFetch } from "./supabase.ts";

const PORT = Number(process.argv[2]);
const PASSWORD = "richtiges-passwort";

const database = await createDatabase();
await addHabits(database);
const asServer = supabaseFetch(database, "sb_secret_test");

const users = new Map(); // E-Mail -> { id, email }
const tokens = new Map(); // Zugriffstoken -> { user, id }
const refreshTokens = new Map(); // Erneuerungstoken -> { user, id }, id ist die Sitzung eines Geräts

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function createSession(user, id = randomUUID()) {
  const now = Math.floor(Date.now() / 1000);
  // „kurz-…“ bekommt fast abgelaufene Tokens, damit die App sie bei jedem Aufruf erneuern muss.
  const lifetime = user.email.includes("kurz-") ? 5 : 3600;
  const claims = { sub: user.id, email: user.email, role: "authenticated", aal: "aal1", iat: now, exp: now + lifetime, jti: randomUUID() };
  const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.${encode("test")}`;
  const refresh_token = randomUUID();
  tokens.set(access_token, { user, id });
  refreshTokens.set(refresh_token, { user, id });
  return { access_token, refresh_token, token_type: "bearer", expires_in: lifetime, expires_at: now + lifetime, user: describe(user) };
}

const describe = ({ id, email }) => ({ id, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });

const server = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  const url = new URL(request.url, "http://localhost");
  const route = `${request.method} ${url.pathname.replace("/auth/v1", "")}`;
  const send = (status, data) => response.writeHead(status, { "content-type": "application/json" }).end(data === undefined ? undefined : JSON.stringify(data));
  const fail = (status, code) => send(status, { code, error_code: code, msg: code });

  if (route === "GET /bereit") return send(200, {});
  // Nur für Tests: Störung für ein einzelnes Konto ein- und ausschalten. „daten“ stört nur Herunterladen und Löschen, die Anmeldung geht weiter.
  if (route === "POST /stoerung") {
    users.get(body.email).broken = body.broken;
    return send(200, {});
  }
  // Empfang und Import schreiben mit dem Schlüssel des Servers, die Seite „Konto“ mit der Anmeldung der Person.
  if (url.pathname.startsWith("/rest/v1/") && !request.headers.authorization) {
    const { apikey = "", prefer = "" } = request.headers;
    const answer = await asServer(url, { method: request.method, headers: { apikey, prefer }, body: JSON.stringify(body), signal: AbortSignal.timeout(5_000) });
    const text = await answer.text();
    return send(answer.status, text ? JSON.parse(text) : undefined);
  }
  if (request.headers.apikey !== "sb_publishable_test") return fail(401, "no_authorization");

  if (route === "POST /token") {
    if (url.searchParams.get("grant_type") === "refresh_token") {
      const known = refreshTokens.get(body.refresh_token);
      if (known?.user.broken === true) return fail(503, "unexpected_failure");
      return known ? send(200, createSession(known.user, known.id)) : fail(400, "refresh_token_not_found");
    }
    if (body.email.startsWith("gesperrt")) return fail(429, "over_request_rate_limit");
    if (body.email.startsWith("stoerung")) return fail(500, "unexpected_failure");
    if (body.password !== PASSWORD) return fail(400, "invalid_credentials");
    if (!users.has(body.email)) users.set(body.email, { id: randomUUID(), email: body.email });
    return send(200, createSession(users.get(body.email)));
  }

  const session = tokens.get(request.headers.authorization?.replace("Bearer ", ""));
  if (!session) return fail(403, "bad_jwt");
  const { user, id: sessionId } = session;
  if (user.broken === true || (user.broken === "daten" && url.pathname.startsWith("/rest/v1/rpc/"))) return fail(503, "unexpected_failure");

  if (url.pathname.startsWith("/rest/v1/")) {
    const { status, data } = await restAs(database, { sub: user.id, role: "authenticated", aal: "aal1" }, request.method, url, body);
    return send(status, data);
  }
  if (route === "GET /user") return send(200, describe(user));
  if (route === "POST /logout") {
    const all = url.searchParams.get("scope") !== "local";
    for (const list of [tokens, refreshTokens]) {
      for (const [token, entry] of list) if (entry.id === sessionId || (all && entry.user === user)) list.delete(token);
    }
    return send(204);
  }
  return fail(404, "not_found");
});

server.listen(PORT);
