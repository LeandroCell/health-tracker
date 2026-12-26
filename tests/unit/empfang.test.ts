import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../../app/api/ingest/route";
import { POST as POST_SAMPLES } from "../../app/api/ingest/health/route";
import { GET } from "../../app/api/ingest/next/route";
import openapi from "../../contracts/openapi.json";
import { createDatabase, supabaseFetch } from "../support/supabase";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../contracts/fixtures/${name}.json`, import.meta.url), "utf8"));
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

// Erfundene Schlüssel und Personen, nur für diese Tests.
const KEY_A = `ht_${"a".repeat(43)}`;
const KEY_B = `ht_${"b".repeat(43)}`;
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";

const ajv = addFormats(new Ajv2020({ strict: false })).addSchema(openapi, "vertrag");
const matches = (schema: string, data: unknown) => ajv.validate({ $ref: `vertrag#/components/schemas/${schema}` }, data);

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("reset role; truncate ingest_keys, sync_runs, daily_metrics, sleep_segments, health_values, health_requests");
  await db.query("insert into ingest_keys (key_hash, person_id) values ($1, $2), ($3, $4)", [hash(KEY_A), PERSON_A, hash(KEY_B), PERSON_B]);
  vi.stubEnv("SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
  vi.stubGlobal("fetch", supabaseFetch(db, "test-secret"));
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-16T08:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function send(body: unknown, key: string | null = KEY_A) {
  return POST(
    new Request("https://app.test/api/ingest", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function expectError(response: Response, status: number, code: string) {
  const body = await response.json();
  expect({ status: response.status, code: body.error?.code }).toEqual({ status, code });
  expect(matches("Error", body)).toBe(true);
  return body.error.message as string;
}

const metrics = async () => (await db.query("select person_id, day::text, metric, source, value, time_zone from daily_metrics order by person_id, day, metric")).rows;
const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0]!.n;
const daily = (...dailyMetrics: object[]) => ({ ...fixture("ingest-request"), dailyMetrics });

type Phase = [start: string, end: string, phase: string];
/** Eine Übertragung nur mit Schlafphasen. */
const night = (...phases: Phase[]) => ({ ...daily(), sleepSegments: phases.map(([start, end, phase]) => ({ start, end, phase })) });
const phases = async (person = PERSON_A) =>
  (await db.query<{ row: string }>(
    `select to_char(start_at at time zone 'UTC', 'DD HH24:MI') || '-' || to_char(end_at at time zone 'UTC', 'HH24:MI') || ' ' || phase as row
     from sleep_segments where person_id = $1 order by start_at, phase`, [person])).rows.map(({ row }) => row);

test("speichert gültige Werte beim Besitzer des Schlüssels", async () => {
  const response = await send(fixture("ingest-request"));
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(matches("IngestResponse", body)).toBe(true);
  expect(body).toMatchObject({ acceptedCount: 4, rejected: [] });
  const row = { person_id: PERSON_A, day: "2026-01-15", source: "apple", time_zone: "Europe/Berlin" };
  expect(await metrics()).toEqual([
    { ...row, metric: "hrv_sdnn", value: 62 },
    { ...row, metric: "resting_hr", value: 54 },
    { ...row, metric: "sleep_minutes", value: 460 },
    { ...row, metric: "steps", value: 8240 },
  ]);
  expect((await db.query("select id, person_id, accepted_count, rejected_count from sync_runs")).rows).toEqual([
    { id: body.syncRunId, person_id: PERSON_A, accepted_count: 4, rejected_count: 0 },
  ]);
});

test("lehnt Anfragen ohne Schlüssel ab", async () => {
  await expectError(await send(fixture("ingest-request"), null), 401, "UNAUTHORIZED");
  expect(await count("sync_runs")).toBe(0);
});

test.each([["unbekannt", `ht_${"c".repeat(43)}`], ["falsch aufgebaut", "geheim"], ["Prüfsumme statt Schlüssel", hash(KEY_A)]])("lehnt Schlüssel ab: %s", async (_, key) => {
  await expectError(await send(fixture("ingest-request"), key), 401, "UNAUTHORIZED");
  expect(await count("daily_metrics")).toBe(0);
});

test("lehnt gesperrte Schlüssel sofort ab", async () => {
  await db.query("update ingest_keys set revoked_at = now() where key_hash = $1", [hash(KEY_A)]);
  await expectError(await send(fixture("ingest-request")), 401, "UNAUTHORIZED");
});

test("speichert nichts, wenn der Schlüssel während der Übertragung gesperrt wird", async () => {
  const working = globalThis.fetch;
  vi.stubGlobal("fetch", (async (input, init) => {
    if (String(input).endsWith("/save_ingest")) await db.query("update ingest_keys set revoked_at = now()");
    return working(input, init);
  }) as typeof fetch);
  await expectError(await send(fixture("ingest-request")), 401, "UNAUTHORIZED");
  expect(await count("daily_metrics")).toBe(0);
});

test("prüft den Schlüssel vor dem Inhalt", async () => {
  await expectError(await send("kein json", null), 401, "UNAUTHORIZED");
});

test("meldet kaputtes JSON", async () => {
  await expectError(await send("{"), 400, "INVALID_JSON");
});

test.each([
  ["Feld fehlt", { schemaVersion: 1, source: "apple", timeZone: "Europe/Berlin" }],
  ["Person mitgeschickt", { ...fixture("ingest-request"), personId: PERSON_B }],
  ["andere Quelle", { ...fixture("ingest-request"), source: "garmin" }],
  ["erfundene Zeitzone", { ...fixture("ingest-request"), timeZone: "Europe/Atlantis" }],
  ["Abstand statt Zeitzone", { ...fixture("ingest-request"), timeZone: "+01:00" }],
  ["unbekannter Messwert", daily({ day: "2026-01-15", metric: "hrv_garmin", value: 50 })],
  ["Tag gibt es nicht", daily({ day: "2026-02-30", metric: "steps", value: 50 })],
  ["Jahr 0 kennt die Datenbank nicht", daily({ day: "0000-01-01", metric: "steps", value: 50 })],
  ["Zahl als Text", daily({ day: "2026-01-15", metric: "steps", value: "50" })],
  ["leerer Wert", daily({ day: "2026-01-15", metric: "steps", value: null })],
  ["unbekannte Phase", night(["2026-01-14T22:00:00Z", "2026-01-15T05:00:00Z", "nap"])],
  ["Phase nicht in UTC", night(["2026-01-14T22:00:00+01:00", "2026-01-15T05:00:00Z", "core"])],
  ["Phase im Jahr 0", night(["0000-01-01T22:00:00Z", "2026-01-15T05:00:00Z", "core"])],
  ["Phase im Jahr 500", night(["0500-01-01T22:00:00Z", "0500-01-02T05:00:00Z", "core"])],
  ["Phase endet im Jahr 0", night(["2026-01-14T22:00:00Z", "0000-01-01T05:00:00Z", "core"])],
  ["Phase mit Schaltsekunde", night(["2026-01-14T22:00:00Z", "2026-01-14T23:59:60Z", "core"])],
  ["nur null", null],
])("lehnt falsche Form ganz ab: %s", async (_, body) => {
  await expectError(await send(body), 422, "VALIDATION_ERROR");
  expect(await count("daily_metrics")).toBe(0);
  expect(await count("sync_runs")).toBe(0);
});

test("lehnt nur den unmöglichen Wert ab und meldet ihn", async () => {
  const response = await send(fixture("ingest-request-impossible"));
  const { syncRunId, ...body } = await response.json();
  const { syncRunId: exampleId, ...expected } = fixture("ingest-response-partial");
  expect(response.status).toBe(200);
  expect(typeof syncRunId).toBe(typeof exampleId);
  expect(body).toEqual(expected);
  expect(await metrics()).toMatchObject([{ metric: "steps", value: 8240 }]);
  expect((await db.query("select accepted_count, rejected_count from sync_runs")).rows).toEqual([{ accepted_count: 1, rejected_count: 1 }]);
});

test.each([
  ["steps", 1, 200000],
  ["resting_hr", 20, 200],
  ["hrv_sdnn", 1, 500],
  ["sleep_minutes", 1, 1440],
  ["weight", 20, 400],
])("Grenzen von %s: %d bis %d", async (metric, min, max) => {
  const day = "2026-01-15";
  const at = async (value: number) => (await (await send(daily({ day, metric, value }))).json()).acceptedCount;
  expect([await at(min - 0.1), await at(min), await at(max), await at(max + 0.1)]).toEqual([0, 1, 1, 0]);
});

test("0 zählt als fehlender Wert und wird nie gespeichert", async () => {
  const body = await (await send(daily({ day: "2026-01-15", metric: "steps", value: 0 }))).json();
  expect(body.rejected).toEqual([{ list: "dailyMetrics", index: 0, code: "OUT_OF_RANGE" }]);
  expect(await count("daily_metrics")).toBe(0);
});

test("Zukunft richtet sich nach dem Ort, nicht nach UTC", async () => {
  vi.setSystemTime(new Date("2026-01-15T23:30:00Z")); // In Berlin ist schon der 16., in New York noch der 15.
  const today = daily({ day: "2026-01-16", metric: "steps", value: 10 });
  expect((await (await send(today)).json()).rejected).toEqual([]);
  expect((await (await send({ ...today, timeZone: "America/New_York" })).json()).rejected).toEqual([{ list: "dailyMetrics", index: 0, code: "FUTURE_DATE" }]);
});

test("zweimal senden ergibt dasselbe Ergebnis, auch gleichzeitig", async () => {
  await send(fixture("ingest-request"));
  const before = await metrics();
  const responses = await Promise.all([send(fixture("ingest-request")), send(fixture("ingest-request"))]);
  expect(responses.map((response) => response.status)).toEqual([200, 200]);
  expect(await metrics()).toEqual(before);
  expect(await count("sync_runs")).toBe(3);
});

test("neuer Wert ersetzt den alten, Weglassen löscht nichts", async () => {
  await send(fixture("ingest-request"));
  await send({ ...daily({ day: "2026-01-15", metric: "steps", value: 9000 }), timeZone: "Europe/Lisbon" });
  expect(await count("daily_metrics")).toBe(4);
  expect(await metrics()).toContainEqual(expect.objectContaining({ metric: "steps", value: 9000, time_zone: "Europe/Lisbon" }));
});

test("derselbe Tag doppelt in einer Übertragung: der letzte Wert gilt", async () => {
  const response = await send(daily({ day: "2026-01-15", metric: "steps", value: 100 }, { day: "2026-01-15", metric: "steps", value: 200 }));
  expect(response.status).toBe(200);
  expect(await metrics()).toMatchObject([{ value: 200 }]);
});

test("zwei Personen überschreiben sich nicht", async () => {
  await send(daily({ day: "2026-01-15", metric: "steps", value: 100 }), KEY_A);
  await send(daily({ day: "2026-01-15", metric: "steps", value: 200 }), KEY_B);
  expect(await metrics()).toMatchObject([{ person_id: PERSON_A, value: 100 }, { person_id: PERSON_B, value: 200 }]);
});

test("Wert von Hand bleibt neben dem Uhrwert erhalten", async () => {
  await db.query("insert into daily_metrics (person_id, day, metric, source, value, time_zone) values ($1, '2026-01-15', 'weight', 'manual', 80, 'Europe/Berlin')", [PERSON_A]);
  await send(daily({ day: "2026-01-15", metric: "weight", value: 81 }));
  expect(await count("daily_metrics")).toBe(2);
});

test("leere Übertragung wird als Übertragung vermerkt", async () => {
  expect(await (await send(daily())).json()).toMatchObject({ acceptedCount: 0, rejected: [] });
  expect(await count("sync_runs")).toBe(1);
});

test("lehnt zu große Pakete ab, auch ohne Größenangabe", async () => {
  await expectError(await send(" ".repeat(1_000_001)), 413, "PAYLOAD_TOO_LARGE");
});

test("Störung der Datenbank: allgemeine Antwort, keine Werte im Protokoll", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const working = globalThis.fetch;
  vi.stubGlobal("fetch", (async (input, init) => (String(input).endsWith("/save_ingest") ? new Response("Wert 8240 kaputt", { status: 500 }) : working(input, init))) as typeof fetch);
  const message = await expectError(await send(fixture("ingest-request")), 500, "INTERNAL_ERROR");
  const written = message + JSON.stringify(log.mock.calls);
  expect(log).toHaveBeenCalledOnce();
  for (const secret of ["8240", KEY_A, hash(KEY_A), "test-secret"]) expect(written).not.toContain(secret);
});

test.each([
  ["Adresse und Schlüssel vertauscht", "sb_secret_GEHEIM", "https://test.supabase.co"],
  ["Umbruch mitten im Schlüssel", "https://test.supabase.co", "sb_secret_GE\nHEIM"],
])("falsche Einrichtung verrät den Schlüssel nicht im Protokoll: %s", async (_, url, key) => {
  vi.unstubAllGlobals(); // Das echte fetch scheitert hier vor jeder Verbindung.
  vi.stubEnv("SUPABASE_URL", url);
  vi.stubEnv("SUPABASE_SECRET_KEY", key);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await expectError(await send(fixture("ingest-request")), 500, "INTERNAL_ERROR");
  expect(log).toHaveBeenCalledOnce();
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/sb_secret|HEIM/);
});

test("Antwort ohne JSON landet nicht im Protokoll", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => new Response("<html>8240"));
  await expectError(await send(fixture("ingest-request")), 500, "INTERNAL_ERROR");
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/html|8240/);
});

test("fehlende Einrichtung führt zu 500 statt zu einem offenen Empfang", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  await expectError(await send(fixture("ingest-request")), 500, "INTERNAL_ERROR");
});

test.each(["anon", "authenticated"])("Rolle %s kommt nicht an die Funktionen des Empfangs", async (role) => {
  await send(fixture("ingest-request"));
  await db.exec(`set role ${role}`);
  await expect(db.query("select ingest_person($1)", [hash(KEY_A)])).rejects.toThrow("permission denied for function");
  await expect(db.query("select save_ingest($1, 'Europe/Berlin', '[]', 0)", [hash(KEY_A)])).rejects.toThrow("permission denied for function");
});

describe("Schlafphasen", () => {
  const CORE: Phase = ["2026-01-14T22:00:00Z", "2026-01-15T00:00:00Z", "core"];
  const DEEP: Phase = ["2026-01-15T00:00:00Z", "2026-01-15T05:00:00Z", "deep"];
  const SAVED = ["14 22:00-00:00 core", "15 00:00-05:00 deep"];
  const minutes = async () => (await metrics()).map((row) => row as { day: string; metric: string; value: number }).filter(({ metric }) => metric === "sleep_minutes").map(({ day, value }) => [day, value]);
  const answer = async (body: object, key = KEY_A) => {
    const response = await send(body, key);
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(matches("IngestResponse", result)).toBe(true);
    return result;
  };

  test("speichert das Beispiel aus dem Vertrag und zählt Werte und Phasen", async () => {
    const example = fixture("ingest-request-sleep");
    const body = await answer(example);
    expect(body).toMatchObject({ acceptedCount: example.dailyMetrics.length + example.sleepSegments.length, rejected: [] });
    expect(await phases()).toHaveLength(example.sleepSegments.length);
  });

  test("zweimal senden ergibt dasselbe, auch gleichzeitig, und eine Korrektur ersetzt die Nacht", async () => {
    await answer(night(CORE, DEEP));
    await Promise.all([answer(night(CORE, DEEP)), answer(night(CORE, DEEP))]);
    expect(await phases()).toEqual(SAVED);
    expect(await minutes()).toEqual([["2026-01-15", 420]]);
    await answer(night(DEEP));
    expect(await phases()).toEqual([SAVED[1]]);
    expect(await minutes()).toEqual([["2026-01-15", 300]]);
  });

  test("ohne Phasen, leer oder nur wach ändert nichts", async () => {
    await answer(night(CORE, DEEP));
    await answer(daily());
    await answer(night());
    await answer(night(["2026-01-14T23:00:00Z", "2026-01-15T00:00:00Z", "awake"]));
    expect(await phases()).toEqual(SAVED);
    expect(await minutes()).toEqual([["2026-01-15", 420]]);
  });

  test.each([
    ["Ende vor Beginn", ["2026-01-15T03:00:00Z", "2026-01-15T02:00:00Z", "rem"], "END_BEFORE_START"],
    ["Ende gleich Beginn", ["2026-01-15T03:00:00Z", "2026-01-15T03:00:00Z", "rem"], "END_BEFORE_START"],
    ["länger als ein Tag", ["2026-01-14T23:00:00Z", "2026-01-15T23:00:01Z", "awake"], "OUT_OF_RANGE"],
    ["in der Zukunft", ["2026-01-15T03:00:00Z", "2026-01-15T09:00:00Z", "rem"], "FUTURE_DATE"],
  ] as [string, Phase, string][])("eine unmögliche Phase lehnt ihre ganze Nacht ab, die alte bleibt: %s", async (_, wrong, code) => {
    vi.setSystemTime(new Date(code === "FUTURE_DATE" ? "2026-01-15T08:00:00Z" : "2026-01-17T08:00:00Z"));
    await answer(night(CORE, DEEP));
    const before: Phase = ["2026-01-13T22:00:00Z", "2026-01-14T05:00:00Z", "core"];
    const body = await answer(night(before, DEEP, wrong));
    expect(body).toMatchObject({ acceptedCount: 1, rejected: [{ list: "sleepSegments", index: 1, code: "NIGHT_INCOMPLETE" }, { list: "sleepSegments", index: 2, code }] });
    expect(await phases()).toEqual(["13 22:00-05:00 core", ...SAVED]);
    expect(await minutes()).toEqual([["2026-01-14", 420], ["2026-01-15", 420]]);
    expect((await db.query("select accepted_count, rejected_count from sync_runs order by rejected_count desc limit 1")).rows).toEqual([{ accepted_count: 1, rejected_count: 2 }]);
  });

  test("die Uhr des iPhones darf wenige Minuten vorgehen", async () => {
    vi.setSystemTime(new Date("2026-01-15T04:56:00Z"));
    expect((await answer(night(CORE, DEEP))).rejected).toEqual([]);
    vi.setSystemTime(new Date("2026-01-15T04:54:00Z"));
    expect((await answer(night(CORE, DEEP))).acceptedCount).toBe(0);
  });

  // Welche Nacht verworfen wird, muss dieselbe sein, die auch die Datenbank ersetzen würde.
  test.each([
    ["Winter", "Europe/Berlin", "2026-01-15T17:00:00Z"],
    ["Sommerzeit beginnt", "Europe/Berlin", "2026-03-29T16:00:00Z"],
    ["Sommerzeit endet", "Europe/Berlin", "2026-10-25T17:00:00Z"],
    ["Umstellung um Mitternacht", "Africa/Cairo", "2026-10-29T15:00:00Z"],
    ["auf Reisen", "America/New_York", "2026-01-15T23:00:00Z"],
  ])("die Nacht wechselt um 18 Uhr am Ort: %s", async (_, timeZone, evening) => {
    const at = (minutes: number) => new Date(Date.parse(evening) + minutes * 60_000).toISOString();
    vi.setSystemTime(new Date(at(3 * 24 * 60)));
    const wrong: Phase = [at(120), at(60), "rem"];
    const last: Phase = [at(-1), at(0), "core"];
    const first: Phase = [at(0), at(1), "core"];
    const { rejected } = await answer({ ...night(last, first, wrong), timeZone });
    expect(rejected.map(({ index }: { index: number }) => index)).toEqual([1, 2]);
    await answer({ ...night(first), timeZone });
    expect(await count("sleep_segments")).toBe(2);
  });

  test("die Nacht des anderen Kontos bleibt unberührt", async () => {
    await answer(night(CORE, DEEP), KEY_B);
    await answer(night(DEEP));
    expect(await phases(PERSON_B)).toEqual(SAVED);
    expect(await phases()).toEqual([SAVED[1]]);
  });

  test("5000 Phasen passen in eine Übertragung, eine mehr nicht", async () => {
    const start = Date.parse("2025-12-20T00:00:00Z");
    const at = (minute: number) => new Date(start + minute * 60_000).toISOString();
    const many = (amount: number) => night(...Array.from({ length: amount }, (_, index): Phase => [at(index * 5), at(index * 5 + 1), index % 2 ? "awake" : "core"]));
    expect((await answer(many(5000))).acceptedCount).toBe(5000);
    await expectError(await send(many(5001)), 422, "VALIDATION_ERROR");
  });
});

describe("Bremse", () => {
  /** Trägt frühere Übertragungen ein, `minutes` vor der gestellten Uhrzeit. */
  const earlier = (person: string, amount: number, minutes: number) =>
    db.query(
      "insert into sync_runs (person_id, received_at, accepted_count, rejected_count) select $1, $2::timestamptz, 1, 0 from generate_series(1, $3::int)",
      [person, new Date(Date.now() - minutes * 60_000).toISOString(), amount],
    );

  test("nimmt 60 Übertragungen in zehn Minuten an, die nächste nicht mehr", async () => {
    await earlier(PERSON_A, 59, 9);
    expect((await send(fixture("ingest-request"))).status).toBe(200);
    const before = await metrics();
    await expectError(await send(daily({ day: "2026-01-14", metric: "steps", value: 100 })), 429, "RATE_LIMITED");
    expect(await metrics()).toEqual(before);
    expect(await count("sync_runs")).toBe(60);
  });

  test("gibt nach zehn Minuten wieder frei", async () => {
    await earlier(PERSON_A, 60, 11);
    expect((await send(fixture("ingest-request"))).status).toBe(200);
  });

  test("bremst die andere Person nicht", async () => {
    await earlier(PERSON_A, 60, 1);
    expect((await send(fixture("ingest-request"), KEY_B)).status).toBe(200);
  });
});

describe("sieben Tage auf einmal", () => {
  test.each([
    ["im Frühjahr", "2026-03-31T08:00:00Z", ["2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29", "2026-03-30", "2026-03-31"]],
    ["im Herbst", "2026-10-27T08:00:00Z", ["2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27"]],
  ])("über die Zeitumstellung %s: jeder Tag genau einmal, auch gleichzeitig gesendet", async (_, now, days) => {
    vi.setSystemTime(new Date(now));
    const week = daily(...days.map((day, index) => ({ day, metric: "steps", value: 1000 + index })));
    const responses = [await send(week), ...(await Promise.all([send(week), send(week)]))];
    expect(await Promise.all(responses.map(async (response) => (await response.json()).acceptedCount))).toEqual([7, 7, 7]);
    expect(await metrics()).toMatchObject(days.map((day, index) => ({ day, value: 1000 + index })));
    expect(await count("daily_metrics")).toBe(7);
  });

  // Nach der Umstellung beginnt der Tag in Berlin eine Stunde früher oder später als am Tag davor.
  test.each([
    ["Frühjahr, 23:30 Uhr", "2026-03-29T21:30:00Z", "2026-03-30", false],
    ["Frühjahr, 0:30 Uhr", "2026-03-29T22:30:00Z", "2026-03-30", true],
    ["Herbst, 23:30 Uhr", "2026-10-25T22:30:00Z", "2026-10-26", false],
    ["Herbst, 0:30 Uhr", "2026-10-25T23:30:00Z", "2026-10-26", true],
  ])("Tageswechsel am Tag der Umstellung: %s", async (_, now, day, accepted) => {
    vi.setSystemTime(new Date(now));
    const { rejected } = await (await send(daily({ day, metric: "steps", value: 10 }))).json();
    expect(rejected).toEqual(accepted ? [] : [{ list: "dailyMetrics", index: 0, code: "FUTURE_DATE" }]);
  });
});

describe("was als Nächstes fehlt", () => {
  const ask = (key: string | null = KEY_A, timeZone = "Europe/Berlin") =>
    GET(new Request(`https://app.test/api/ingest/next?timeZone=${timeZone}`, { headers: key ? { authorization: `Bearer ${key}` } : {} }));
  /** Alles, was über zehn Minuten hinweg an die Reihe kommt. */
  const all = async (key = KEY_A) => {
    const start = Date.now();
    const found = new Set<number | null>();
    for (let minute = 0; minute < 10; minute++) {
      vi.setSystemTime(start + minute * 60_000);
      const body = await (await ask(key)).json();
      expect(matches("NextTask", body)).toBe(true);
      found.add(body.daysAgo);
    }
    vi.setSystemTime(start);
    return [...found].sort();
  };
  const fresh = () => db.query("update daily_metrics set updated_at = $1", [new Date().toISOString()]);

  test("gesendete Tage fallen weg, bis nichts mehr fehlt", async () => {
    expect(await all()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    await send(daily({ day: "2026-01-16", metric: "sleep_minutes", value: 400 }, ...["15", "14", "12", "11", "10", "09"].map((day) => ({ day: `2026-01-${day}`, metric: "steps", value: 5 }))));
    await fresh();
    expect(await all()).toEqual([3]);
    await send(daily({ day: "2026-01-13", metric: "steps", value: 5 }));
    expect(await all()).toEqual([null]);
  });

  test("die Werte der anderen Person zählen nicht", async () => {
    await send(daily({ day: "2026-01-14", metric: "steps", value: 5 }), KEY_B);
    await fresh();
    expect(await all()).toContain(2);
    expect(await all(KEY_B)).not.toContain(2);
  });

  test("nur mit gültigem Schlüssel und echter Zeitzone", async () => {
    await expectError(await ask(null), 401, "UNAUTHORIZED");
    await expectError(await ask(`ht_${"c".repeat(43)}`), 401, "UNAUTHORIZED");
    await expectError(await ask(KEY_A, "Europe/Atlantis"), 422, "VALIDATION_ERROR");
  });

  test("Störung der Datenbank: allgemeine Antwort", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("kaputt", { status: 500 }));
    await expectError(await ask(), 500, "INTERNAL_ERROR");
  });
});

describe("verlangte Messungen", () => {
  const packet = (rows: string[], { type = "Sleep", day = "2026-01-16", timeZone = "Europe/Berlin", as = "rows" } = {}) =>
    `type: ${type}\nday: ${day}\ntimeZone: ${timeZone}\nas: ${as}\n\n${rows.join("\n")}`;
  const row = (start: string, end: string, value: string) => [start, end, value, "", "Uhr von Test"].join("\t");
  const post = (body: string, key: string | null = KEY_A) =>
    POST_SAMPLES(new Request("https://app.test/api/ingest/health", { method: "POST", headers: key ? { authorization: `Bearer ${key}` } : {}, body }));
  const lastNight = [
    row("2026-01-15T22:55:00+01:00", "2026-01-16T06:30:00+01:00", "Im Bett"),
    row("2026-01-15T23:00:00+01:00", "2026-01-16T02:00:00+01:00", "Kern"),
    row("2026-01-16T02:00:00+01:00", "2026-01-16T02:10:00+01:00", "Wach"),
    row("2026-01-16T02:10:00+01:00", "2026-01-16T04:10:00+01:00", "Tief"),
    row("2026-01-16T04:10:00+01:00", "2026-01-16T05:10:00+01:00", "REM"),
  ];
  const saved = ["15 22:00-01:00 core", "16 01:00-01:10 awake", "16 01:10-03:10 deep", "16 03:10-04:10 rem"];

  test("Schlaf wird mit Phasen und Dauer gespeichert, auch doppelt gesendet", async () => {
    for (let time = 0; time < 2; time++) {
      const response = await post(packet(lastNight));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(matches("SamplesResponse", body)).toBe(true);
      expect(body).toEqual({ acceptedCount: 4, rejected: [] });
      expect(await phases()).toEqual(saved);
      expect(await metrics()).toMatchObject([{ person_id: PERSON_A, day: "2026-01-16", metric: "sleep_minutes", value: 360 }]);
    }
    expect(await phases(PERSON_B)).toEqual([]);
  });

  test("englische Namen und die Schreibweise in Spalten ergeben dasselbe", async () => {
    const english = lastNight.map((line) => line.replace("Im Bett", "In Bed").replace("Kern", "Core").replace("Wach", "Awake").replace("Tief", "Deep").split("\t"));
    const columns = [0, 1, 2, 3, 4].map((column) => `---\n${english.map((cells) => cells[column] || "count").join("\n")}`);
    await post(packet(columns, { as: "columns" }));
    expect(await phases()).toEqual(saved);
  });

  test("eine nur zur Hälfte gefundene andere Nacht überschreibt nichts", async () => {
    await send(night(["2026-01-14T22:00:00Z", "2026-01-15T05:00:00Z", "core"]));
    await post(packet([row("2026-01-15T05:00:00+01:00", "2026-01-15T06:00:00+01:00", "Kern"), ...lastNight]));
    expect(await phases()).toEqual(["14 22:00-05:00 core", ...saved]);
  });

  test("Nacht der Zeitumstellung behält ihre wirkliche Dauer", async () => {
    vi.setSystemTime(new Date("2026-03-29T09:00:00Z"));
    await post(packet([row("2026-03-28T23:00:00+01:00", "2026-03-29T07:00:00+02:00", "Kern")], { day: "2026-03-29" }));
    expect(await metrics()).toMatchObject([{ day: "2026-03-29", value: 420 }]);
  });

  test.each([
    ["kein Schlaf an dem Tag", packet([])],
    ["nur im Bett", packet([lastNight[0]!])],
    ["Messwert ohne Tabelle", packet([row("2026-01-16T08:00:00+01:00", "2026-01-16T08:00:00+01:00", "5")], { type: "Blood Glucose" })],
    ["Messwert, den es noch nicht gibt", packet([], { type: "Ganz neu" })],
  ])("nichts zu speichern ist kein Fehler: %s", async (_, body) => {
    const response = await post(body);
    expect([response.status, await response.json()]).toEqual([200, { acceptedCount: 0, rejected: [] }]);
    expect(await count("sync_runs")).toBe(0);
  });

  test.each([
    ["leer", ""], ["ohne Tag", packet([], { day: "" })], ["Tag, den es nicht gibt", packet([], { day: "2026-02-30" })],
    ["Zeitzone", packet([], { timeZone: "Europe/Atlantis" })], ["Aufbau", packet([], { as: "geheim" })],
    ["Zeitpunkt", packet([row("gestern", "heute", "geheim")])], ["fehlende Spalte", packet(["2026-01-15T23:00:00+01:00\tgeheim"])],
    ["ungleiche Spalten", packet(["---\na\nb\n---\na\n---\ngeheim\n---\na\n---\na"], { as: "columns" })],
  ])("falsche Form: %s", async (_, body) => {
    expect(await expectError(await post(body), 422, "VALIDATION_ERROR")).not.toContain("geheim");
    expect(await count("sleep_segments")).toBe(0);
  });

  test("ohne gültigen Schlüssel, zu groß, bei Störung", async () => {
    await expectError(await post(packet(lastNight), null), 401, "UNAUTHORIZED");
    await expectError(await post("a".repeat(1_000_001)), 413, "PAYLOAD_TOO_LARGE");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("kaputt", { status: 500 }));
    await expectError(await post(packet(lastNight)), 500, "INTERNAL_ERROR");
  });

  test("nur der neue Kurzbefehl wird nach Schlafphasen gefragt", async () => {
    const ask = async (version: string) =>
      (await GET(new Request(`https://app.test/api/ingest/next?timeZone=Europe/Berlin${version}`, { headers: { authorization: `Bearer ${KEY_A}` } }))).json();
    const [old, current] = [await ask(""), await ask("&version=5")];
    expect(Object.keys(old)).toEqual(["daysAgo"]);
    expect(matches("NextTask", current)).toBe(true);
    expect(current).toEqual({ daysAgo: old.daysAgo, read: ["Sleep"], readDaysAgo: old.daysAgo, readAs: "rows" });
  });

  test("hat der alte Kurzbefehl die Woche nur mit Dauer geschickt, holt der neue die Phasen einmal nach", async () => {
    vi.setSystemTime(new Date("2026-01-16T14:00:00Z"));
    const ask = async (version = "&version=5") =>
      (await GET(new Request(`https://app.test/api/ingest/next?timeZone=Europe/Berlin${version}`, { headers: { authorization: `Bearer ${KEY_A}` } }))).json();
    const days = Array.from({ length: 8 }, (_, index) => `2026-01-${String(16 - index).padStart(2, "0")}`);
    await send({ ...night(), dailyMetrics: days.flatMap((day, index) => [{ day, metric: "steps", value: 5000 }, ...(index < 2 ? [{ day, metric: "sleep_minutes", value: 400 }] : [])]) });
    expect(await ask("")).toEqual({ daysAgo: null });
    const next = await ask();
    expect(matches("NextTask", next)).toBe(true);
    expect(next).toEqual({ daysAgo: null, read: ["Sleep"], readDaysAgo: 0, readAs: "rows" });
    await post(packet(lastNight));
    expect(await ask()).toMatchObject({ readDaysAgo: 1 });
    await post(packet([row("2026-01-14T23:00:00+01:00", "2026-01-15T06:00:00+01:00", "Kern")], { day: "2026-01-15" }));
    expect(await ask()).toMatchObject({ daysAgo: null, read: ["Heart Rate"] });
  });
});

describe("alle Messwerte", () => {
  const ask = async (key = KEY_A) => {
    const response = await GET(new Request("https://app.test/api/ingest/next?timeZone=Europe/Berlin&version=5", { headers: { authorization: `Bearer ${key}` } }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(matches("NextTask", body)).toBe(true);
    // Die Datenbank rechnet mit der echten Uhr, die Tests mit einer gestellten.
    await db.query("update health_requests set asked_at = $1 where asked_at > '2026-06-01'", [new Date().toISOString()]);
    return body;
  };
  const answer = async (type: string, rows: string[], { key = KEY_A, day = "2026-01-15" } = {}) => {
    const response = await POST_SAMPLES(new Request("https://app.test/api/ingest/health", {
      method: "POST", headers: { authorization: `Bearer ${key}` }, body: `type: ${type}\nday: ${day}\ntimeZone: Europe/Berlin\nas: rows\n\n${rows.join("\n")}`,
    }));
    await db.query("update health_requests set answered_at = $1 where answered_at > '2026-06-01'", [new Date(Date.now() + 1).toISOString()]);
    return response;
  };
  const row = (time: string, value: string, unit = "count/min") => [`2026-01-15T${time}:00+01:00`, `2026-01-15T${time}:00+01:00`, value, unit, "Uhr von Test"].join("\t");
  const stored = async (person = PERSON_A) => (await db.query<{ row: string }>(
    "select concat_ws(' ', metric, day, hour, samples, average, unit) as row from health_values where person_id = $1 order by metric, day, hour", [person])).rows.map((item) => item.row);
  /** Schritte und Schlaf der Woche sind da, es fehlt also nichts Wichtigeres. */
  const weekIsComplete = async (key = KEY_A) => {
    const days = Array.from({ length: 8 }, (_, index) => `2026-01-${String(16 - index).padStart(2, "0")}`);
    await send({ ...night(...days.map((day): Phase => [`${day}T00:00:00Z`, `${day}T05:00:00Z`, "core"])), dailyMetrics: days.slice(1).map((day) => ({ day, metric: "steps", value: 5000 })) }, key);
    await db.query("update daily_metrics set updated_at = $1", [new Date().toISOString()]);
  };

  test("fragt erst, wenn nichts Wichtigeres fehlt, und merkt sich die Frage", async () => {
    expect((await ask()).read).toEqual(["Sleep"]);
    expect(await count("health_requests")).toBe(0);
    await weekIsComplete();
    expect(await ask()).toEqual({ daysAgo: null, read: ["Heart Rate"], readDaysAgo: 1, readAs: "columns" });
    expect(await count("health_requests")).toBe(1);
  });

  test("fragen, antworten, speichern, nächste Frage", async () => {
    await weekIsComplete();
    await ask();
    const response = await answer("Heart Rate", [row("07:10", "55"), row("07:50", "65"), row("18:00", "150")]);
    const body = await response.json();
    expect(matches("SamplesResponse", body)).toBe(true);
    expect([response.status, body]).toEqual([200, { acceptedCount: 2, rejected: [] }]);
    expect(await stored()).toEqual(["heart_rate 2026-01-15 7 2 60 count/min", "heart_rate 2026-01-15 18 1 150 count/min", "heart_rate 2026-01-15 24 3 90 count/min"]);
    expect(await stored(PERSON_B)).toEqual([]);
    expect(await ask()).toEqual({ daysAgo: null, read: ["Heart Rate", "Active Calories"], readDaysAgo: 2, readAs: "columns" });
  });

  test("auch „nichts gemessen“ ist eine Antwort", async () => {
    await weekIsComplete();
    await ask();
    expect(await (await answer("Heart Rate", [])).json()).toEqual({ acceptedCount: 0, rejected: [] });
    // Der nächste Tag darf gleich drankommen. Bekannt ist der Messwert damit noch nicht.
    expect(await ask()).toMatchObject({ read: ["Heart Rate"], readDaysAgo: 2 });
    expect(await count("sync_runs")).toBe(1);
  });

  test("in Spalten, so wie der Server es verlangt", async () => {
    const cells = [row("07:10", "55"), row("07:50", "65")].map((line) => line.split("\t"));
    const body = [0, 1, 2, 3, 4].map((column) => `\n---\n${cells.map((line) => line[column]).join("\n")}`).join("");
    const response = await POST_SAMPLES(new Request("https://app.test/api/ingest/health", {
      method: "POST", headers: { authorization: `Bearer ${KEY_A}` }, body: `type: Heart Rate\nday: 2026-01-15\ntimeZone: Europe/Berlin\nas: columns\n\n${body}`,
    }));
    expect(await response.json()).toEqual({ acceptedCount: 1, rejected: [] });
    expect(await stored()).toEqual(["heart_rate 2026-01-15 7 2 60 count/min", "heart_rate 2026-01-15 24 2 60 count/min"]);
  });

  test.each([
    ["unlesbare Zahl", [row("07:10", "55"), row("08:10", "geheim")], "Empfang: Heart Rate mit 1 unlesbaren Zahlen"],
    ["zum Teil unbekannte Einheit", [row("07:10", "55"), row("08:10", "55", "Takte")], "Empfang: Heart Rate mit unbekannter Einheit „Takte“"],
  ])("ein unvollständiger Tag ersetzt keinen vollständigen: %s", async (_, rows, message) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await answer("Heart Rate", [row("07:10", "50"), row("08:10", "50")]);
    const before = await stored();
    expect(await (await answer("Heart Rate", rows)).json()).toEqual({ acceptedCount: 0, rejected: [] });
    expect(await stored()).toEqual(before);
    expect(log.mock.calls).toEqual([[message]]);
  });

  test("ein alter Tag ganz ohne Schritte hält die Messwerte nicht auf", async () => {
    await weekIsComplete();
    await db.exec("delete from daily_metrics where day = '2026-01-12'");
    const turns = [await ask()];
    vi.setSystemTime(Date.now() + 60_000);
    turns.push(await ask());
    expect(turns).toEqual(expect.arrayContaining([
      { daysAgo: 4, read: ["Sleep"], readDaysAgo: 4, readAs: "rows" },
      { daysAgo: 4, read: ["Heart Rate"], readDaysAgo: 1, readAs: "columns" },
    ]));
  });

  test("kurz vor der Bremse fragt der Server nichts Zusätzliches, damit Schritte und Schlaf durchkommen", async () => {
    await weekIsComplete();
    await db.query("insert into sync_runs (person_id, accepted_count, rejected_count, received_at) select $1, 1, 0, $2::timestamptz from generate_series(1, 40)", [PERSON_A, new Date().toISOString()]);
    expect(await ask()).toEqual({ daysAgo: null });
  });

  test("eine unbekannte Einheit speichert nichts, gilt nicht als Antwort und steht ohne Werte im Protokoll", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await weekIsComplete();
    await ask();
    expect(await (await answer("Heart Rate", [row("07:10", "55", "Takte")])).json()).toEqual({ acceptedCount: 0, rejected: [] });
    expect(await stored()).toEqual([]);
    expect((await db.query("select answered_at from health_requests")).rows).toEqual([{ answered_at: null }]);
    expect(log.mock.calls).toEqual([["Empfang: Heart Rate mit unbekannter Einheit „Takte“"]]);
  });

  test("lange oder seltsame Einheiten kommen nicht ins Protokoll", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await answer("Heart Rate", [row("07:10", "55", "geheim <b>12345</b> und noch viel mehr Text")]);
    expect(String(log.mock.calls)).not.toContain("geheim");
  });

  test.each([["heute, der Tag ist noch nicht vorbei", "2026-01-16"], ["morgen", "2026-01-17"], ["lange her", "2025-12-01"], ["vor der ersten Uhr", "1999-01-01"]])("andere Tage bleiben, wie sie sind: %s", async (_, day) => {
    const response = await answer("Heart Rate", [row("07:10", "55").replaceAll("2026-01-15", day)], { day });
    expect([response.status, await response.json()]).toEqual([200, { acceptedCount: 0, rejected: [] }]);
    expect([await count("health_values"), await count("health_requests")]).toEqual([0, 0]);
  });

  test("fehlen die Tabellen noch, läuft der Kurzbefehl weiter wie bisher", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await weekIsComplete();
    const real = supabaseFetch(db, "test-secret");
    for (const missing of ["health_requests", "ask_health_values"]) {
      vi.stubGlobal("fetch", (async (input, init) => (String(input).includes(missing) ? new Response("kaputt", { status: 404 }) : real(input, init))) as typeof fetch);
      expect(await ask()).toEqual({ daysAgo: null });
    }
  });

  test("der alte Kurzbefehl wird nicht gefragt, jede Person hat ihre eigenen Fragen", async () => {
    await weekIsComplete();
    await weekIsComplete(KEY_B);
    const old = await GET(new Request("https://app.test/api/ingest/next?timeZone=Europe/Berlin", { headers: { authorization: `Bearer ${KEY_A}` } }));
    expect(await old.json()).toEqual({ daysAgo: null });
    await ask();
    await answer("Heart Rate", [row("07:10", "55")]);
    expect((await ask(KEY_B)).read).toEqual(["Heart Rate"]);
    expect(await stored(PERSON_B)).toEqual([]);
  });

  test("Schlüssel während der Übertragung gesperrt: nichts gespeichert", async () => {
    const real = supabaseFetch(db, "test-secret");
    vi.stubGlobal("fetch", (async (input, init) => {
      if (String(input).includes("save_health_values")) await db.exec("update ingest_keys set revoked_at = now()");
      return real(input, init);
    }) as typeof fetch);
    await expectError(await answer("Heart Rate", [row("07:10", "55")]), 401, "UNAUTHORIZED");
    expect(await stored()).toEqual([]);
  });
});
