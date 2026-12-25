import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../../app/api/mitteilungen/route";
import { getPublicKey } from "../../mitteilungen/senden";
import { createDatabase, queryAs, supabaseFetch } from "../support/supabase";

// Erfundene Personen, Geräte und Schlüssel, nur für diese Tests.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const claims = (sub: string) => ({ sub, role: "authenticated", aal: "aal1" });
const DEVICE_A = "https://web.push.apple.com/geraet-a";
const DEVICE_B = "https://fcm.googleapis.com/fcm/send/geraet-b";
const newKey = (curve: string) => generateKeyPairSync("ec", { namedCurve: curve }).privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
const KEY = newKey("P-256");

let db: PGlite;
beforeAll(async () => {
  db = await createDatabase();
});
afterAll(() => db.close());
beforeEach(() => db.exec("truncate reminders, push_devices, entries"));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const remind = (person: string, at: string, zone = "Europe/Berlin") => db.query("insert into reminders (person_id, remind_at, time_zone) values ($1, $2, $3)", [person, at, zone]);
const addDevice = (person: string, endpoint: string) => db.query("insert into push_devices (person_id, endpoint) values ($1, $2)", [person, endpoint]);
const write = (person: string, at: string) => db.query("insert into entries (id, person_id, occurred_at, time_zone, mood) values (gen_random_uuid(), $1, $2, 'Europe/Berlin', 3)", [person, at]);
const due = async (now: string) => {
  const { rows } = await queryAs(db, "service_role", null, "select take_due_reminders($1) as devices", [now]);
  return (rows[0] as { devices: { endpoint: string }[] }).devices.map(({ endpoint }) => endpoint).sort();
};

describe("wer jetzt eine Erinnerung bekommt", () => {
  beforeEach(async () => {
    await remind(PERSON_A, "20:00");
    await addDevice(PERSON_A, DEVICE_A);
  });

  test("ab der Uhrzeit am Ort, höchstens zwei Stunden lang", async () => {
    expect(await due("2026-01-15T18:59:59Z")).toEqual([]);
    expect(await due("2026-01-15T21:00:01Z")).toEqual([]);
    expect(await due("2026-01-15T19:00:00Z")).toEqual([DEVICE_A]);
  });

  test("im Sommer zur selben Uhrzeit am Ort", async () => {
    expect(await due("2026-07-15T17:59:59Z")).toEqual([]);
    expect(await due("2026-07-15T18:00:00Z")).toEqual([DEVICE_A]);
  });

  test("nur einmal am Tag, am nächsten wieder", async () => {
    expect(await due("2026-01-15T19:00:00Z")).toEqual([DEVICE_A]);
    expect(await due("2026-01-15T19:15:00Z")).toEqual([]);
    expect(await due("2026-01-16T19:15:00Z")).toEqual([DEVICE_A]);
  });

  test("nicht, wenn heute schon etwas im Tagebuch steht", async () => {
    await write(PERSON_A, "2026-01-14T23:30:00Z"); // 0:30 Uhr am 15.
    expect(await due("2026-01-15T19:00:00Z")).toEqual([]);
    expect(await due("2026-01-16T19:00:00Z")).toEqual([DEVICE_A]);
  });

  test("ein Eintrag von gestern oder vom anderen ändert nichts", async () => {
    await write(PERSON_A, "2026-01-14T22:30:00Z"); // 23:30 Uhr am 14.
    await write(PERSON_B, "2026-01-15T12:00:00Z");
    expect(await due("2026-01-15T19:00:00Z")).toEqual([DEVICE_A]);
  });

  test("auf jedem eigenen Gerät, nie auf dem des anderen", async () => {
    await addDevice(PERSON_A, `${DEVICE_A}-2`);
    await addDevice(PERSON_B, DEVICE_B);
    expect(await due("2026-01-15T19:00:00Z")).toEqual([DEVICE_A, `${DEVICE_A}-2`]);
  });

  test("ohne Gerät gilt der Tag nicht als erinnert", async () => {
    await remind(PERSON_B, "20:00");
    expect(await due("2026-01-15T19:00:00Z")).toEqual([DEVICE_A]);
    await addDevice(PERSON_B, DEVICE_B);
    expect(await due("2026-01-15T19:15:00Z")).toEqual([DEVICE_B]);
  });

  test("auch spät am Abend, aber nicht mehr nach Mitternacht", async () => {
    await db.exec("update reminders set remind_at = '23:30'");
    expect(await due("2026-01-15T23:10:00Z")).toEqual([]);
    expect(await due("2026-01-15T22:45:00Z")).toEqual([DEVICE_A]);
  });
});

describe("was die Erinnerungen nicht aufhält", () => {
  test("ein Eintrag am Ende der Zeitrechnung stört niemanden", async () => {
    await remind(PERSON_A, "20:00");
    await addDevice(PERSON_A, DEVICE_A);
    await write(PERSON_B, "294276-12-31T23:59:59Z");
    await write(PERSON_A, "294276-12-31T23:59:59Z");
    expect(await due("2026-01-15T19:00:00Z")).toEqual([DEVICE_A]);
  });

  test("sehr viele Geräte: nur die zehn neuesten", async () => {
    await remind(PERSON_A, "20:00");
    await db.query("insert into push_devices (person_id, endpoint, created_at) select $1, 'https://web.push.apple.com/' || n, timestamptz '2026-01-01T00:00:00Z' + n * interval '1 minute' from generate_series(1, 30) n", [PERSON_A]);
    expect(await due("2026-01-15T19:00:00Z")).toEqual(Array.from({ length: 10 }, (_, index) => `https://web.push.apple.com/${index + 21}`));
  });

  test("zugestellt wird höchstens zwei Stunden lang und nie nach Mitternacht am Ort", async () => {
    const seconds = async (now: string) => (await db.query<{ devices: { seconds: number }[] }>("select take_due_reminders($1) as devices", [now])).rows[0]!.devices.map((device) => device.seconds);
    await remind(PERSON_A, "20:00");
    await addDevice(PERSON_A, DEVICE_A);
    expect(await seconds("2026-01-15T19:00:00Z")).toEqual([7200]);
    await db.exec("update reminders set remind_at = '23:30', last_day = null");
    expect(await seconds("2026-01-15T22:45:00Z")).toEqual([15 * 60]);
  });
});

describe("was die Datenbank annimmt", () => {
  const add = (endpoint: string) => queryAs(db, "authenticated", claims(PERSON_A), "insert into push_devices (endpoint) values ($1)", [endpoint]);

  test.each([
    DEVICE_A, DEVICE_B, "https://updates.push.services.mozilla.com/wpush/v2/abc", "https://db5p.notify.windows.com/w/?token=abc%2f",
  ])("Adresse eines Anbieters: %s", async (endpoint) => {
    await add(endpoint);
  });

  test.each([
    "http://web.push.apple.com/a", "https://web.push.apple.com", "https://push.apple.com.example.org/a", "https://example.org/push.apple.com/a",
    "https://web.push.apple.com@example.org/a", "https://web.push.apple.com:8443/a", "https://evil-fcm.googleapis.com/a", "https://localhost/a",
    "https://169.254.169.254/push.apple.com/", "https://web.push.apple.com/a b", "https://web.push.apple.com/a\nb", `https://web.push.apple.com/${"a".repeat(1000)}`,
  ])("keine fremde Adresse: %s", async (endpoint) => {
    await expect(add(endpoint)).rejects.toThrow(/check constraint/);
  });

  test("keine erfundene Zeitzone, sie würde die Erinnerungen aller stoppen", async () => {
    const save = (zone: string) => queryAs(db, "authenticated", claims(PERSON_A), "insert into reminders (remind_at, time_zone) values ('20:00', $1)", [zone]);
    await expect(save("Europa/Bärlin")).rejects.toThrow(/time zone/);
    await save("Europe/Berlin");
  });

  test("keine Uhrzeit nach 23:30", async () => {
    await expect(remind(PERSON_A, "23:31")).rejects.toThrow(/check constraint/);
  });
});

describe("der Aufruf von Vercel", () => {
  const SECRET = "geheimnis-nur-fuer-tests";
  let pushed: { url: string; init: RequestInit }[];
  let answer: (url: string) => Response;

  beforeEach(async () => {
    vi.stubEnv("SUPABASE_URL", "https://test.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
    vi.stubEnv("MITTEILUNGEN_SCHLUESSEL", KEY);
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(console, "error").mockImplementation(() => {});
    pushed = [];
    answer = () => new Response(null, { status: 201 });
    const database = supabaseFetch(db, "test-secret");
    vi.stubGlobal("fetch", (async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://test.supabase.co/")) return database(input, init);
      pushed.push({ url, init: init! });
      return answer(url);
    }) as typeof fetch);
    // Zu jeder Tageszeit fällig, egal wann der Test läuft: eine Zeitzone, in der es gerade zwischen 12 und 13 Uhr ist.
    const offset = 12 - new Date().getUTCHours();
    const zone = `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
    await remind(PERSON_A, "12:00", zone);
    await addDevice(PERSON_A, DEVICE_A);
    await remind(PERSON_B, "12:00", zone);
    await addDevice(PERSON_B, DEVICE_B);
  });

  const call = (authorization?: string) => POST(new Request("https://app.test/api/mitteilungen", { method: "POST", headers: authorization ? { authorization } : {} }));
  const devices = async () => (await db.query<{ endpoint: string }>("select endpoint from push_devices order by endpoint")).rows.map(({ endpoint }) => endpoint);

  test("ohne oder mit falschem Geheimnis passiert nichts", async () => {
    for (const header of [undefined, "Bearer falsch", SECRET, "Bearer "]) expect((await call(header)).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    for (const header of [undefined, "Bearer ", "Bearer undefined"]) expect((await call(header)).status).toBe(401);
    expect(pushed).toEqual([]);
  });

  test("weckt jedes Gerät einmal, ohne Inhalt und mit gültigem Ausweis", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect([response.status, await response.json()]).toEqual([200, { sent: 2, gone: 0, failed: 0 }]);
    expect(pushed.map(({ url }) => url).sort()).toEqual([DEVICE_B, DEVICE_A].sort());
    const { init } = pushed.find(({ url }) => url === DEVICE_A)!;
    expect(init).toMatchObject({ method: "POST", redirect: "error" });
    expect(init.body).toBeUndefined();

    const headers = new Headers(init.headers);
    expect(headers.get("ttl")).toBe("7200"); // Dort ist es Mittag.
    const [, token, key] = headers.get("authorization")!.match(/^vapid t=(\S+), k=(\S+)$/)!;
    expect(key).toBe(getPublicKey());
    const raw = Buffer.from(key!, "base64url");
    expect([raw.length, raw[0]]).toEqual([65, 4]);
    const [head, body, signature] = token!.split(".");
    const publicKey = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${head}.${body}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature!, "base64url"))).toBe(true);
    const parse = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
    expect(parse(head!)).toEqual({ typ: "JWT", alg: "ES256" });
    const { aud, exp, sub } = parse(body!);
    expect([aud, sub]).toEqual(["https://web.push.apple.com", "https://github.com/Leosen03/health-tracker"]);
    expect(exp * 1000 - Date.now()).toBeGreaterThan(0);
    expect(exp * 1000 - Date.now()).toBeLessThan(24 * 60 * 60_000);

    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ sent: 0, gone: 0, failed: 0 });
  });

  test("ein abgemeldetes Gerät verschwindet, ein gestörter Anbieter löscht nichts", async () => {
    answer = (url) => new Response(null, { status: url === DEVICE_A ? 410 : 500 });
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ sent: 0, gone: 1, failed: 1 });
    expect(await devices()).toEqual([DEVICE_B]);
  });

  test("ein nicht erreichbarer Anbieter hält die anderen nicht auf", async () => {
    answer = (url) => {
      if (url === DEVICE_A) throw new TypeError("fetch failed");
      return new Response(null, { status: 201 });
    };
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ sent: 1, gone: 0, failed: 1 });
  });

  test("ins Protokoll kommt keine Adresse", async () => {
    answer = () => new Response(null, { status: 403 });
    await call(`Bearer ${SECRET}`);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("geraet");
  });

  test("ohne Schlüssel bleibt die Erinnerung für später stehen", async () => {
    vi.stubEnv("MITTEILUNGEN_SCHLUESSEL", "");
    expect((await call(`Bearer ${SECRET}`)).status).toBe(503);
    vi.stubEnv("MITTEILUNGEN_SCHLUESSEL", KEY);
    expect((await (await call(`Bearer ${SECRET}`)).json()).sent).toBe(2);
  });

  test("ein Schlüssel mit falscher Kurve fällt sofort auf", async () => {
    vi.stubEnv("MITTEILUNGEN_SCHLUESSEL", newKey("P-384"));
    expect(() => getPublicKey()).toThrow("passt nicht");
  });
});
