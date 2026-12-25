import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../../app/api/ingest/route";
import { GET } from "../../app/api/read/route";
import openapi from "../../contracts/openapi.json";
import { createDatabase, queryAs, supabaseFetch } from "../support/supabase";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../contracts/fixtures/${name}.json`, import.meta.url), "utf8"));
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

// Erfundene Schlüssel, Personen und Werte, nur für diese Tests.
const KEY_A = `hr_${"a".repeat(43)}`;
const KEY_B = `hr_${"b".repeat(43)}`;
const SENDING_KEY = `ht_${"a".repeat(43)}`;
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";
const DAY = "2026-01-15";

const ajv = addFormats(new Ajv2020({ strict: false })).addSchema(openapi, "vertrag");
const matches = (schema: string, data: unknown) => ajv.validate({ $ref: `vertrag#/components/schemas/${schema}` }, data);

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("truncate read_keys, ingest_keys, sync_runs, daily_metrics, sleep_segments, weight_entries, weight_profile, weight_photos, entries");
  await db.query("insert into read_keys (key_hash, person_id) values ($1, $2), ($3, $4)", [hash(KEY_A), PERSON_A, hash(KEY_B), PERSON_B]);
  await db.query("insert into ingest_keys (key_hash, person_id) values ($1, $2)", [hash(SENDING_KEY), PERSON_A]);
  vi.stubEnv("SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
  vi.stubGlobal("fetch", supabaseFetch(db, "test-secret"));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const call = (query: string, key: string | null = KEY_A) =>
  GET(new Request(`https://app.test/api/read${query}`, { headers: key ? { authorization: `Bearer ${key}` } : {} }));

async function read(from = DAY, to = from, key = KEY_A) {
  const response = await call(`?from=${from}&to=${to}`, key);
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(matches("ReadResponse", body), JSON.stringify(ajv.errors)).toBe(true);
  // Der Vertrag lässt neue Felder zu, damit Programme daran nicht scheitern. Hier fällt jedes auf, das niemand eingetragen hat.
  expect(Object.keys(body).sort()).toEqual(Object.keys(openapi.components.schemas.ReadResponse.properties).sort());
  return body;
}

async function expectError(response: Response, status: number, code: string) {
  const body = await response.json();
  expect({ status: response.status, code: body.error?.code }).toEqual({ status, code });
  expect(matches("Error", body)).toBe(true);
  return body.error.message as string;
}

const addMetric = (person: string, metric: string, value: number, { day = DAY, source = "garmin" } = {}) =>
  db.query("insert into daily_metrics (person_id, day, metric, source, value, time_zone) values ($1, $2, $3, $4, $5, 'Europe/Berlin')", [person, day, metric, source, value]);
const addWeight = (person: string, weight: number, { day = DAY, note = "", details = {} as object } = {}) =>
  db.query("insert into weight_entries (person_id, day, weight, note, details) values ($1, $2, $3, $4, $5)", [person, day, weight, note, details]);
const addProfile = (person: string, goal: number) => db.query("insert into weight_profile (person_id, height, age, goal) values ($1, 187, 43, $2)", [person, goal]);
const addSegment = (person: string, start: string, end: string, { phase = "core", source = "garmin", zone = "Europe/Berlin" } = {}) =>
  db.query("insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone) values ($1, $2, $3, $4, $5, $6)", [person, start, end, phase, source, zone]);

test("die Beispielantwort entspricht dem Vertrag, und genau sie kommt bei diesen Werten heraus", async () => {
  const example = fixture("read-response");
  expect(matches("ReadResponse", example)).toBe(true);
  for (const { day, metric, source, value } of example.dailyMetrics) await addMetric(PERSON_A, metric, value, { day, source });
  for (const { start, end, phase, source } of example.sleepSegments) await addSegment(PERSON_A, start, end, { phase, source });
  await addWeight(PERSON_A, 80.6, { day: "2026-01-14" });
  await addWeight(PERSON_A, 80.4, { details: { m: { waist: 90.5, arm: 34 }, src: { waist: "tape", arm: "tape" } } });
  await addProfile(PERSON_A, 79);
  expect(await read("2026-01-14", "2026-01-15")).toEqual(example);
});

test("ohne Werte sind die Listen leer, und das Ziel fehlt", async () => {
  expect(await read()).toEqual({ schemaVersion: 1, from: DAY, to: DAY, dailyMetrics: [], sleepSegments: [], weightEntries: [], weightGoal: null });
});

test("jeder Schlüssel liefert nur die Werte seiner Person, auch am selben Tag", async () => {
  for (const [person, add] of [[PERSON_A, 0], [PERSON_B, 1]] as const) {
    await addMetric(person, "steps", 5000 + add);
    await addWeight(person, 80 + add);
    await addProfile(person, 70 + add);
    await addSegment(person, `2026-01-15T0${add}:00:00Z`, "2026-01-15T03:00:00Z");
  }
  const [a, b] = [await read(), await read(DAY, DAY, KEY_B)];
  expect([a.dailyMetrics[0].value, a.weightEntries[0].weight, a.weightGoal, a.sleepSegments[0].start]).toEqual([5000, 80, 70, "2026-01-15T00:00:00.000Z"]);
  expect([b.dailyMetrics[0].value, b.weightEntries[0].weight, b.weightGoal, b.sleepSegments[0].start]).toEqual([5001, 81, 71, "2026-01-15T01:00:00.000Z"]);
  for (const list of ["dailyMetrics", "weightEntries", "sleepSegments"]) expect([a[list].length, b[list].length]).toEqual([1, 1]);
});

test("nichts Privates verlässt die App", async () => {
  const photo = "11111111-1111-4111-8111-111111111111";
  await addProfile(PERSON_A, 79);
  await db.query("insert into weight_photos (id, person_id, content) values ($1, $2, 'fotoinhalt')", [photo, PERSON_A]);
  await db.query("insert into entries (person_id, id, occurred_at, time_zone, mood, note) values ($1, $1, '2026-01-15T07:00:00Z', 'Europe/Berlin', 3, 'tagebuchnotiz')", [PERSON_A]);
  await addMetric(PERSON_A, "weight", 66.6);
  await addWeight(PERSON_A, 80.4, {
    note: "gewichtsnotiz",
    details: {
      photos: { front: photo },
      m: { waist: 90.5, hip: 101.25, chest: 102.25, arm: "33", extra: 5 },
      src: { waist: "tape", hip: "claude", arm: "tape", extra: "tape" },
      marks: { waist: [0.123, 0.456, 0.789] },
      look: [{ r: "einschaetzung", s: 1, t: "fototext" }],
    },
  });
  const body = await read();
  // Geschätzte Umfänge, solche ohne Herkunft und unbekannte Angaben fehlen.
  expect(body.weightEntries).toEqual([{ day: DAY, weight: 80.4, measurements: { waist: 90.5 } }]);
  expect(body.dailyMetrics).toEqual([]);
  const text = JSON.stringify(body);
  for (const secret of [photo, "fotoinhalt", "notiz", "101.25", "102.25", "0.123", "einschaetzung", "fototext", "187", "43", "66.6", PERSON_A, KEY_A, hash(KEY_A)]) expect(text).not.toContain(secret);
});

test("von Hand gilt vor der Uhr, die beiden HRV-Werte bleiben getrennt", async () => {
  await addMetric(PERSON_A, "sleep_minutes", 400, { source: "apple" });
  await addMetric(PERSON_A, "sleep_minutes", 450, { source: "manual" });
  await addMetric(PERSON_A, "hrv_sdnn", 62, { source: "apple" });
  await addMetric(PERSON_A, "hrv_garmin", 41);
  expect((await read()).dailyMetrics).toEqual([
    { day: DAY, metric: "hrv_garmin", source: "garmin", value: 41 },
    { day: DAY, metric: "hrv_sdnn", source: "apple", value: 62 },
    { day: DAY, metric: "sleep_minutes", source: "manual", value: 450 },
  ]);
});

test("Änderungen und gelöschte Werte erscheinen beim nächsten Abruf", async () => {
  await addMetric(PERSON_A, "steps", 100);
  await addWeight(PERSON_A, 80);
  expect(await read()).toMatchObject({ dailyMetrics: [{ value: 100 }], weightEntries: [{ weight: 80 }] });
  await db.exec("update daily_metrics set value = 200; delete from weight_entries");
  expect(await read()).toMatchObject({ dailyMetrics: [{ value: 200 }], weightEntries: [] });
});

test("beide Grenztage zählen mit, die Tage daneben nicht", async () => {
  for (const day of ["2026-01-13", "2026-01-14", "2026-01-15", "2026-01-16"]) {
    await addMetric(PERSON_A, "steps", 100, { day });
    await addWeight(PERSON_A, 80, { day });
  }
  const body = await read("2026-01-14", "2026-01-15");
  for (const list of ["dailyMetrics", "weightEntries"]) expect(body[list].map(({ day }: { day: string }) => day)).toEqual(["2026-01-14", "2026-01-15"]);
});

test("eine Nacht zählt zum Tag des Aufwachens, am Ort von 18 bis 18 Uhr", async () => {
  // Berlin hat im Januar eine Stunde Vorsprung vor UTC: 17:00 UTC ist 18:00 Uhr.
  await addSegment(PERSON_A, "2026-01-14T16:59:59Z", "2026-01-14T17:30:00Z", { phase: "rem" });
  await addSegment(PERSON_A, "2026-01-14T17:00:00Z", "2026-01-14T18:00:00Z", { phase: "core" });
  await addSegment(PERSON_A, "2026-01-15T16:59:59Z", "2026-01-15T17:30:00Z", { phase: "deep" });
  await addSegment(PERSON_A, "2026-01-15T17:00:00Z", "2026-01-15T18:00:00Z", { phase: "awake" });
  // Dieselbe Uhrzeit in New York ist erst Mittag.
  await addSegment(PERSON_A, "2026-01-15T17:30:00Z", "2026-01-15T18:00:00Z", { phase: "unspecified", zone: "America/New_York" });
  const phases = async (day: string) => (await read(day)).sleepSegments.map(({ phase }: { phase: string }) => phase);
  expect(await phases("2026-01-14")).toEqual(["rem"]);
  expect(await phases("2026-01-15")).toEqual(["core", "deep", "unspecified"]);
  expect(await phases("2026-01-16")).toEqual(["awake"]);
});

test("in der Nacht der Zeitumstellung bleibt alles bei der richtigen Nacht", async () => {
  await addSegment(PERSON_A, "2026-03-28T17:00:00Z", "2026-03-28T18:00:00Z"); // 18 Uhr Winterzeit
  await addSegment(PERSON_A, "2026-03-29T15:59:59Z", "2026-03-29T16:30:00Z"); // eine Sekunde vor 18 Uhr Sommerzeit
  await addSegment(PERSON_A, "2026-03-29T16:00:00Z", "2026-03-29T16:30:00Z"); // 18 Uhr Sommerzeit
  expect((await read("2026-03-29")).sleepSegments).toHaveLength(2);
  expect((await read("2026-03-30")).sleepSegments).toHaveLength(1);
});

test("400 Tage kommen vollständig an, auch bei mehr als 1000 Zeilen", async () => {
  await db.query(`insert into daily_metrics (person_id, day, metric, source, value, time_zone)
    select $1, date '2025-01-01' + n, metric, 'garmin', 100, 'Europe/Berlin' from generate_series(0, 399) n, unnest(array['steps', 'resting_hr', 'sleep_minutes']) metric`, [PERSON_A]);
  await db.query(`insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone)
    select $1, timestamptz '2025-01-01T00:00:00Z' + n * interval '6 hours', timestamptz '2025-01-01T01:00:00Z' + n * interval '6 hours', 'core', 'garmin', 'UTC' from generate_series(0, 1499) n`, [PERSON_A]);
  const body = await read("2025-01-01", "2026-02-04");
  expect(body.dailyMetrics).toHaveLength(1200);
  expect(body.sleepSegments).toHaveLength(1500);
});

test.each([
  ["ohne Zeitraum", ""],
  ["ohne from", `?to=${DAY}`],
  ["ohne to", `?from=${DAY}`],
  ["leer", "?from=&to="],
  ["verdreht", "?from=2026-01-16&to=2026-01-15"],
  ["401 Tage", "?from=2025-01-01&to=2026-02-05"],
  ["kein Datum", "?from=gestern&to=heute"],
  ["mit Uhrzeit", `?from=${DAY}T00:00:00Z&to=${DAY}`],
  ["30. Februar", "?from=2026-02-30&to=2026-03-01"],
  ["Jahr 0", "?from=0000-01-01&to=0000-01-02"],
  ["doppelt", `?from=${DAY}&from=${DAY}&to=${DAY}`],
  ["mit einer Person", `?from=${DAY}&to=${DAY}&person=${PERSON_B}`],
])("lehnt den Zeitraum ab: %s", async (_, query) => {
  await expectError(await call(query), 422, "VALIDATION_ERROR");
});

describe("Schlüssel", () => {
  const query = `?from=${DAY}&to=${DAY}`;

  test("fehlend, falsch, gesperrt oder vom Kurzbefehl: immer dieselbe Antwort", async () => {
    await db.query("update read_keys set revoked_at = now() where key_hash = $1", [hash(KEY_B)]);
    const answers = await Promise.all([null, "geheim", hash(KEY_A), `hr_${"c".repeat(43)}`, KEY_B, SENDING_KEY, `hr_${"a".repeat(42)}`].map(async (key) => {
      const response = await call(query, key);
      return { status: response.status, headers: [...response.headers], text: await response.text() };
    }));
    expect(answers[0]).toMatchObject({ status: 401, text: JSON.stringify(fixture("error-unauthorized")) });
    for (const answer of answers) expect(answer).toEqual(answers[0]);
  });

  test("ein gerade gesperrter Schlüssel gilt sofort nicht mehr", async () => {
    await read();
    await queryAs(db, "authenticated", { sub: PERSON_A, role: "authenticated", aal: "aal1" }, "update public.read_keys set revoked_at = now()");
    await expectError(await call(query), 401, "UNAUTHORIZED");
    await read(DAY, DAY, KEY_B);
  });

  test("ohne Schlüssel erfährt niemand, ob der Zeitraum stimmt", async () => {
    await expectError(await call("?person=1", null), 401, "UNAUTHORIZED");
  });

  test("der Leseschlüssel kann nichts senden, auch wenn seine Prüfsumme beim Empfang stünde", async () => {
    await db.query("insert into ingest_keys (key_hash, person_id) values ($1, $2)", [hash(KEY_A), PERSON_A]);
    const send = (key: string) => POST(new Request("https://app.test/api/ingest", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify(fixture("ingest-request")) }));
    await expectError(await send(KEY_A), 401, "UNAUTHORIZED");
    expect((await db.query("select 1 from daily_metrics")).rows).toEqual([]);
    expect((await send(SENDING_KEY)).status).toBe(200);
  });

  test("der Schlüssel des Kurzbefehls kann nichts lesen, auch wenn seine Prüfsumme hier stünde", async () => {
    await db.query("insert into read_keys (key_hash, person_id) values ($1, $2)", [hash(SENDING_KEY), PERSON_A]);
    await expectError(await call(query, SENDING_KEY), 401, "UNAUTHORIZED");
  });

  test("nach „Alles löschen“ ist auch der Leseschlüssel weg, der andere bleibt", async () => {
    await queryAs(db, "authenticated", { sub: PERSON_A, role: "authenticated", aal: "aal1" }, "select public.delete_my_data()");
    await expectError(await call(query), 401, "UNAUTHORIZED");
    await read(DAY, DAY, KEY_B);
  });

  test("vermerkt den letzten Abruf nur bei Erfolg", async () => {
    const last = async () => (await db.query<{ last_read_at: Date | null }>("select last_read_at from read_keys where key_hash = $1", [hash(KEY_A)])).rows[0]!.last_read_at;
    await call("?from=falsch");
    expect(await last()).toBeNull();
    await read();
    expect(Date.now() - +(await last())!).toBeLessThan(60_000);
    await db.exec("update read_keys set last_read_at = '2026-01-01', window_start = now(), window_count = 60");
    await expectError(await call(query), 429, "RATE_LIMITED");
    expect(await last()).toEqual(new Date("2026-01-01T00:00:00Z"));
  });
});

describe("Bremse", () => {
  const query = `?from=${DAY}&to=${DAY}`;

  test("60 Abrufe in zehn Minuten gehen, der nächste nicht mehr, der andere Schlüssel schon", async () => {
    for (let count = 0; count < 60; count++) expect((await call(query)).status).toBe(200);
    for (let count = 0; count < 3; count++) await expectError(await call(query), 429, "RATE_LIMITED");
    expect((await call(query, KEY_B)).status).toBe(200);
  });

  test("ein Abruf verschiebt den Beginn der zehn Minuten nicht, sonst käme ein regelmäßiges Programm nie wieder frei", async () => {
    await db.exec("update read_keys set window_start = now() - interval '9 minutes', window_count = 5");
    await read();
    expect((await db.query("select window_count, window_start < now() - interval '8 minutes' as same from read_keys where key_hash = $1", [hash(KEY_A)])).rows).toEqual([{ window_count: 6, same: true }]);
  });

  test("nach zehn Minuten geht es weiter, und die Zählung beginnt neu", async () => {
    await db.exec("update read_keys set window_start = now() - interval '10 minutes', window_count = 61");
    await read();
    expect((await db.query("select window_count, window_start > now() - interval '1 minute' as fresh from read_keys where key_hash = $1", [hash(KEY_A)])).rows).toEqual([{ window_count: 1, fresh: true }]);
  });
});

test("die Antwort kommt als Datenstrom ohne feste Länge, denn fertige Antworten begrenzt Vercel", async () => {
  const response = await call(`?from=${DAY}&to=${DAY}`);
  expect(response.headers.get("content-length")).toBeNull();
  expect(response.headers.get("content-type")).toBe("application/json");
});

test("nichts wird zwischengespeichert, und fremde Webseiten dürfen nicht mitlesen", async () => {
  for (const response of [await call(`?from=${DAY}&to=${DAY}`), await call(""), await call("", null)]) {
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect([...response.headers.keys()].filter((name) => name.startsWith("access-control"))).toEqual([]);
  }
});

test("Störung der Datenbank: allgemeine Antwort, keine Werte im Protokoll", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => Response.json({ message: "geheimer Wert 80.4" }, { status: 500 }));
  const message = await expectError(await call(`?from=${DAY}&to=${DAY}`), 500, "INTERNAL_ERROR");
  vi.stubGlobal("fetch", async () => { throw new Error("geheimer Wert 80.4"); });
  await expectError(await call(`?from=${DAY}&to=${DAY}`), 500, "INTERNAL_ERROR");
  expect(message + JSON.stringify(log.mock.calls)).not.toMatch(/80\.4|hr_|[0-9a-f]{64}/);
  expect(log).toHaveBeenCalledTimes(2);
});
