import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { POST } from "../../app/api/import/route";
import { createDatabase, supabaseFetch } from "../support/supabase";

// Erfundene Personen und Werte, nur für diese Tests.
const PERSON_A = "00000000-0000-4000-8000-00000000000a";
const PERSON_B = "00000000-0000-4000-8000-00000000000b";

const session = vi.hoisted(() => ({ claims: null as object | null }));
vi.mock("../../konto/sitzung", () => ({ getAuthClient: async () => ({ auth: { getClaims: async () => ({ data: session.claims && { claims: session.claims }, error: null }) } }) }));

let db: PGlite;
beforeAll(async () => { db = await createDatabase(); });
afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("truncate daily_metrics, sync_runs, sleep_segments");
  session.claims = { sub: PERSON_A };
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

const steps = (value: number, day = "2026-01-15") => ({ day, metric: "steps", value });
async function send(body: unknown) {
  const response = await POST(new Request("https://app.test/api/import", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: response.status, body: await response.json(), cache: response.headers.get("cache-control") };
}
const stored = async () => (await db.query("select person_id, day, metric, source, value, time_zone from daily_metrics order by person_id, day, metric, source")).rows;
const row = (value: number, more = {}) => ({ person_id: PERSON_A, day: "2026-01-15", metric: "steps", source: "apple", value, time_zone: "Europe/Berlin", ...more });

test("speichert Werte für die angemeldete Person", async () => {
  expect(await send({ person: PERSON_A, values: [steps(8000), { day: "2026-01-15", metric: "hrv_sdnn", value: 52.1 }] })).toEqual({ status: 200, body: { saved: 2, refused: 0 }, cache: "no-store" });
  expect(await stored()).toEqual([row(52.1, { metric: "hrv_sdnn" }), row(8000)]);
});

test("zweimal hochladen ergibt dasselbe, ein neuer Wert ersetzt den alten", async () => {
  await db.query("insert into daily_metrics (person_id, day, metric, source, value, time_zone, updated_at) values ($1, '2026-01-15', 'steps', 'apple', 5, 'Asia/Tokyo', '2020-01-01')", [PERSON_A]);
  for (let round = 0; round < 2; round++) await send({ person: PERSON_A, values: [steps(8000)] });
  expect(await stored()).toEqual([row(8000)]);
  expect((await db.query("select updated_at::text as at from daily_metrics")).rows).toEqual([{ at: expect.stringMatching(/^2026-01-16/) }]);
});

test("lässt von Hand Eingetragenes und die andere Person in Ruhe", async () => {
  await db.query("insert into daily_metrics (person_id, day, metric, source, value, time_zone) values ($1, '2026-01-15', 'steps', 'manual', 1, 'Europe/Berlin'), ($2, '2026-01-15', 'steps', 'apple', 2, 'Europe/Berlin')", [PERSON_A, PERSON_B]);
  await send({ person: PERSON_A, values: [steps(8000)] });
  expect(await stored()).toEqual([row(8000), row(1, { source: "manual" }), row(2, { person_id: PERSON_B })]);
});

test("ohne Anmeldung oder mit einem anderen Konto wird nichts gespeichert", async () => {
  expect((await send({ person: PERSON_B, values: [steps(8000)] })).status).toBe(409);
  expect((await send({ values: [steps(8000)] })).status).toBe(409);
  session.claims = null;
  expect((await send({ person: PERSON_A, values: [steps(8000)] })).status).toBe(401);
  expect(await stored()).toEqual([]);
});

test("nimmt große Pakete an und bei doppelten Tagen den letzten Wert", async () => {
  const many = Array.from({ length: 1999 }, (_, index) => steps(index + 1, new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10)));
  expect((await send({ person: PERSON_A, values: [...many, steps(77, "2020-01-01")] })).body).toEqual({ saved: 1999, refused: 0 });
  expect(await stored()).toHaveLength(1999);
  expect((await stored())[0]).toEqual(row(77, { day: "2020-01-01" }));
});

test("speichert unmögliche Werte nicht, zählt sie aber", async () => {
  expect((await send({ person: PERSON_A, values: [steps(8000), steps(900_000, "2026-01-14"), steps(10, "2026-01-17")] })).body).toEqual({ saved: 1, refused: 2 });
  expect((await send({ person: PERSON_A, values: [steps(900_000)] })).body).toEqual({ saved: 0, refused: 1 });
  expect(await stored()).toEqual([row(8000)]);
});

test("lehnt Falsches ganz ab", async () => {
  const wrong = [[], "text", null, [steps(8000), { day: "2026-02-31", metric: "steps", value: 5 }], [{ day: "2026-01-15", metric: "puls", value: 5 }], [{ ...steps(5), person_id: PERSON_B }], Array(2001).fill(steps(1))];
  for (const values of wrong) expect((await send({ person: PERSON_A, values })).status, JSON.stringify(values)?.slice(0, 60)).toBe(422);
  for (const body of ["kein json", "null", "[]"]) expect((await send(body)).status, body).toBeGreaterThanOrEqual(400);
  expect((await send({ person: PERSON_A, values: [steps(1)], rest: "x".repeat(1_000_000) })).status).toBe(413);
  expect(await stored()).toEqual([]);
});

test("Störung: verständliche Antwort, und kein Wert im Protokoll", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => new Response("Wert 7654 kaputt", { status: 503 }));
  const { status, body } = await send({ person: PERSON_A, values: [steps(7654)] });
  expect(status).toBe(500);
  vi.stubGlobal("fetch", async () => { throw new Error("7654"); });
  expect((await send({ person: PERSON_A, values: [steps(7654)] })).status).toBe(500);
  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify([log.mock.calls, body])).not.toMatch(/7654|test-secret/);
});

/** Eine Nacht aus einstündigen Phasen, `from` ist der Beginn in UTC. */
const hours = (from: string, ...phases: string[]) => phases.map((phase, index) => {
  const at = (hour: number) => new Date(Date.parse(from) + hour * 3_600_000).toISOString();
  return { start: at(index), end: at(index + 1), phase };
});
const slept = async () => (await db.query<{ row: string }>("select person_id::text || ' ' || to_char(start_at at time zone 'UTC', 'MM-DD HH24') || ' ' || phase || ' ' || source || ' ' || time_zone as row from sleep_segments order by person_id, start_at, phase")).rows.map(({ row: text }) => text.replace("00000000-0000-4000-8000-00000000000", ""));

test("ergänzt alte Nächte, und zweimal laden ergibt dasselbe", async () => {
  const segments = [...hours("2025-03-29T22:00:00Z", "core", "deep"), ...hours("2025-10-25T23:00:00Z", "rem")];
  for (const kept of [0, 2]) expect((await send({ person: PERSON_A, segments })).body).toEqual({ saved: 3, refused: 0, kept });
  expect(await slept()).toEqual(["a 03-29 22 core apple Europe/Berlin", "a 03-29 23 deep apple Europe/Berlin", "a 10-25 23 rem apple Europe/Berlin"]);
});

test("eine Nacht, die schon Phasen hat, bleibt unverändert, auch wenn sie früher begonnen hat", async () => {
  await db.query("insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone) values ($1, '2026-01-13 20:00Z', '2026-01-13 21:00Z', 'core', 'apple', 'Europe/Berlin'), ($2, '2026-01-12 23:00Z', '2026-01-13 00:00Z', 'rem', 'apple', 'Europe/Berlin')", [PERSON_A, PERSON_B]);
  await send({ person: PERSON_A, segments: [...hours("2026-01-12T23:00:00Z", "deep"), ...hours("2026-01-13T23:00:00Z", "deep", "rem")] });
  expect(await slept()).toEqual(["a 01-12 23 deep apple Europe/Berlin", "a 01-13 20 core apple Europe/Berlin", "b 01-12 23 rem apple Europe/Berlin"]);
});

test("sieht auch hinter 5000 gespeicherten Phasen nach, ob es eine Nacht schon gibt", async () => {
  await db.query("insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone) select $1, t, t + interval '1 minute', 'core', 'apple', 'Europe/Berlin' from generate_series('2026-01-01 20:00Z'::timestamptz, '2026-01-05 08:00Z', interval '1 minute') t", [PERSON_A]);
  await send({ person: PERSON_A, segments: [...hours("2026-01-01T23:00:00Z", "deep"), ...hours("2026-01-04T23:00:00Z", "deep")] });
  expect((await slept()).filter((text) => text.includes("deep"))).toEqual([]);
});

test("Phasen: falsche Form, fremdes Konto und unmögliche Nächte", async () => {
  const [good] = hours("2026-01-12T23:00:00Z", "deep");
  for (const segments of [[], "text", null, [{ ...good, phase: "inBed" }], [{ ...good, start: "gestern" }], Array(5001).fill(good)]) {
    expect((await send({ person: PERSON_A, segments })).status, JSON.stringify(segments)?.slice(0, 60)).toBe(422);
  }
  expect((await send({ person: PERSON_B, segments: [good] })).status).toBe(409);
  expect((await send({ person: PERSON_A, segments: hours("2026-01-16T23:00:00Z", "deep") })).body).toEqual({ saved: 0, refused: 1, kept: 0 });
  expect(await slept()).toEqual([]);
});

test("genau 5000 gespeicherte Phasen: Das Nachsehen hört auf", async () => {
  await db.query("insert into sleep_segments (person_id, start_at, end_at, phase, source, time_zone) select $1, t, t + interval '1 minute', 'core', 'apple', 'Europe/Berlin' from generate_series('2026-01-02 00:00Z'::timestamptz, '2026-01-02 00:00Z'::timestamptz + interval '4999 minutes', interval '1 minute') t", [PERSON_A]);
  const fetch = vi.fn(supabaseFetch(db, "test-secret"));
  vi.stubGlobal("fetch", fetch);
  await send({ person: PERSON_A, segments: [...hours("2026-01-01T23:00:00Z", "deep"), ...hours("2026-01-06T23:00:00Z", "deep")] });
  expect(fetch.mock.calls.length).toBeLessThan(15);
  expect((await slept()).filter((text) => text.includes("deep"))).toEqual(["a 01-06 23 deep apple Europe/Berlin"]);
}, 10_000);
