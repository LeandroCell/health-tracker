// Nachbau der Anmeldung von Supabase für die Browsertests, nur im Arbeitsspeicher.
// Konten entstehen beim ersten Anmelden: „mit-…“ hat schon eine Code-App, alle anderen nicht.
// Passwort und Code sind fest. Einmalcodes richtig auszurechnen ist Aufgabe von Supabase, nicht unsere.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.argv[2]);
const PASSWORD = "richtiges-passwort";
const CODE = "123456";

const users = new Map(); // E-Mail -> { id, email, factors }
const tokens = new Map(); // Zugriffstoken -> { user, aal, id }
const refreshTokens = new Map(); // Erneuerungstoken -> { user, aal, id }, id ist die Sitzung eines Geräts

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function createSession(user, aal, id = randomUUID()) {
  const now = Math.floor(Date.now() / 1000);
  // „kurz-…“ bekommt fast abgelaufene Tokens, damit die App sie bei jedem Aufruf erneuern muss.
  const lifetime = user.email.includes("kurz-") ? 5 : 3600;
  const claims = { sub: user.id, email: user.email, role: "authenticated", aal, iat: now, exp: now + lifetime, jti: randomUUID() };
  const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.${encode("test")}`;
  const refresh_token = randomUUID();
  tokens.set(access_token, { user, aal, id });
  refreshTokens.set(refresh_token, { user, aal, id });
  return { access_token, refresh_token, token_type: "bearer", expires_in: lifetime, expires_at: now + lifetime, user: describe(user) };
}

const describe = ({ id, email, factors }) => ({ id, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, factors, created_at: "2026-01-01T00:00:00Z" });

const server = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  const url = new URL(request.url, "http://localhost");
  const route = `${request.method} ${url.pathname.replace("/auth/v1", "")}`;
  const send = (status, data) => response.writeHead(status, { "content-type": "application/json" }).end(data === undefined ? undefined : JSON.stringify(data));
  const fail = (status, code) => send(status, { code, error_code: code, msg: code });

  if (route === "GET /bereit") return send(200, {});
  // Nur für Tests: Störung für ein einzelnes Konto ein- und ausschalten.
  if (route === "POST /stoerung") {
    users.get(body.email).broken = body.broken;
    return send(200, {});
  }
  if (request.headers.apikey !== "sb_publishable_test") return fail(401, "no_authorization");

  if (route === "POST /token") {
    if (url.searchParams.get("grant_type") === "refresh_token") {
      const known = refreshTokens.get(body.refresh_token);
      if (known?.user.broken) return fail(503, "unexpected_failure");
      return known ? send(200, createSession(known.user, known.aal, known.id)) : fail(400, "refresh_token_not_found");
    }
    if (body.email.startsWith("gesperrt")) return fail(429, "over_request_rate_limit");
    if (body.email.startsWith("stoerung")) return fail(500, "unexpected_failure");
    if (body.password !== PASSWORD) return fail(400, "invalid_credentials");
    if (!users.has(body.email)) {
      const factors = body.email.startsWith("mit-") ? [{ id: randomUUID(), factor_type: "totp", status: "verified" }] : [];
      users.set(body.email, { id: randomUUID(), email: body.email, factors });
    }
    return send(200, createSession(users.get(body.email), "aal1"));
  }

  const session = tokens.get(request.headers.authorization?.replace("Bearer ", ""));
  if (!session) return fail(403, "bad_jwt");
  const { user, aal, id: sessionId } = session;
  if (user.broken) return fail(503, "unexpected_failure");

  if (route === "GET /user") return send(200, describe(user));
  if (route === "POST /logout") {
    const all = url.searchParams.get("scope") !== "local";
    for (const list of [tokens, refreshTokens]) {
      for (const [token, entry] of list) if (entry.id === sessionId || (all && entry.user === user)) list.delete(token);
    }
    return send(204);
  }
  if (route === "POST /factors") {
    // Wie bei Supabase: Wer schon eine Code-App hat, darf ohne Code keine weitere anlegen.
    if (aal !== "aal2" && user.factors.some(({ status }) => status === "verified")) return fail(403, "insufficient_aal");
    if (user.factors.some(({ friendly_name }) => friendly_name === body.friendly_name)) return fail(422, "mfa_factor_name_conflict");
    const factor = { id: randomUUID(), factor_type: "totp", friendly_name: body.friendly_name, status: "unverified" };
    user.factors.push(factor);
    const uri = "otpauth://totp/Health%20Tracker:test?secret=TESTGEHEIMNIS&issuer=Health%20Tracker";
    const qr_code = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"><path d="M1 1h3v3h-3z"/></svg>';
    return send(200, { id: factor.id, type: "totp", friendly_name: factor.friendly_name, totp: { qr_code, secret: "TESTGEHEIMNIS", uri } });
  }

  const [, factorId, action] = url.pathname.match(/\/factors\/([^/]+)\/?(\w*)$/) ?? [];
  const factor = user.factors.find(({ id }) => id === factorId);
  if (!factor) return fail(404, "mfa_factor_not_found");
  if (request.method === "DELETE") {
    if (factor.status === "verified" && aal !== "aal2") return fail(403, "insufficient_aal");
    user.factors.splice(user.factors.indexOf(factor), 1);
    return send(200, { id: factorId });
  }
  if (action === "challenge") return send(200, { id: randomUUID(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 });
  if (action === "verify") {
    if (body.code !== CODE) return fail(422, "mfa_verification_failed");
    factor.status = "verified";
    return send(200, createSession(user, "aal2", sessionId));
  }
  return fail(404, "not_found");
});

server.listen(PORT);
