// Nachbau von Supabase für die Browsertests, nur im Arbeitsspeicher: Anmeldung und Datenbank mit den echten Zugriffsregeln.
// Konten entstehen beim ersten Anmelden, das Passwort ist für alle gleich.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createDatabase, restAs, supabaseFetch } from "./supabase.ts";

const PORT = Number(process.argv[2]);
const PASSWORD = "richtiges-passwort";

const database = await createDatabase();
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

// Nachbau von Open Food Facts mit erfundenen Produkten. Unbekannte Nummern ergeben 404 wie beim Original.
const nutrition = (per, nutrients) => ({ aggregated_set: { preparation: "as_sold", per, nutrients } });
const foods = {
  "2001234567893": [200, { status: "success", product: { product_name: "Haferkekse", brands: "Musterbäckerei", nutrition: nutrition("100g", {
    "energy-kcal": { value: 452, unit: "kcal" }, fat: { value: 18.5, unit: "g" }, "saturated-fat": { value: 7.2, unit: "g" }, carbohydrates: { value: 62, unit: "g" },
    sugars: { value: 21.4, unit: "g" }, fiber: { value: 5.1, unit: "g" }, proteins: { value: 7.9, unit: "g" }, salt: { value: 0.62, unit: "g" },
  }) } }],
  // Lücken und Unmögliches: Fett und Ballaststoffe fehlen, Zucker liegt über den Kohlenhydraten.
  "2009876543213": [200, { status: "success", product: { product_name: "Apfelschorle", nutrition: nutrition("100ml", { "energy-kj": { value: 100 }, carbohydrates: { value: 5 }, sugars: { value: 6 } }) } }],
  "2005550002229": [500, { status: "failure" }],
  "2005550003332": [429, {}],
  "2005550004445": [200, { status: "success", product: { product_name: "<img src=x onerror=alert(1)>Kekse", brands: "<b>Marke</b>", nutrition: nutrition("100g", {}) } }],
};

/** Treffer der Suche nach Namen: nur „Haferkekse“ mit Werten, „Weltkekse“ gibt es erst ohne die Grenze auf Deutschland. */
function searchFoods(query) {
  const hit = (code, product_name, brands, nutriments = {}) => ({ code, product_name, brands, nutriments });
  if (query.includes("Störung")) return [500, {}];
  if (query.includes("Weltkekse")) return [200, { hits: query.includes("germany") ? [] : [hit("2001234567893", "Weltkekse", ["xx:fernweh"], { "energy-kcal_100g": 452 })] }];
  if (query.includes("Haverkeks~2")) return [200, { hits: [hit("2001234567893", "Haferkekse", ["xx:musterbäckerei"], { "energy-kcal_100g": 450 })] }];
  if (!/kekse/i.test(query)) return [200, { hits: [] }];
  return [200, { hits: [
    hit("2005550004445", "<img src=x onerror=alert(1)>Kekse", ["<b>Marke</b>"]),
    hit("2001234567893", "Haferkekse", ["xx:musterbäckerei"], { "energy-kcal_100g": 450, proteins_100g: 8, fat_100g: 18, carbohydrates_100g: 62 }),
  ] }];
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
  if (request.method === "GET" && url.pathname.startsWith("/api/v3.6/product/")) {
    const code = url.pathname.split("/").at(-1);
    const [status, data] = Object.hasOwn(foods, code) ? foods[code] : [404, { status: "failure", result: { id: "product_not_found" } }];
    return send(status, data);
  }
  if (route === "GET /search") return send(...searchFoods(url.searchParams.get("q")));
  // Nur für Tests: Störung für ein einzelnes Konto ein- und ausschalten. „daten“ stört nur Herunterladen und Löschen, der Name einer Tabelle nur diese. Die Anmeldung geht dann weiter.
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
  if (user.broken === true || (user.broken === "daten" && url.pathname.startsWith("/rest/v1/rpc/")) || url.pathname === `/rest/v1/${user.broken}`) return fail(503, "unexpected_failure");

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
