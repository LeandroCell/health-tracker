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
  await db.exec("truncate read_keys, ingest_keys, sync_runs, daily_metrics, sleep_segments, weight_entries, weight_profile, weight_photos, entries, entry_fields, habits, habit_checks, foods, food_log, workouts, nutrition_goals, recipes, recipe_items, shopping_items, health_values, settings, reminders, push_devices, health_requests");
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

type Row = Record<string, unknown>;
const add = (table: string, row: Row) => {
  const names = Object.keys(row);
  return db.query(`insert into ${table} (${names.join(", ")}) values (${names.map((_, at) => `$${at + 1}`).join(", ")})`, Object.values(row));
};
const addEntry = (id: number, occurred_at: string, more: Row = {}, person = PERSON_A) =>
  add("entries", { person_id: person, id: uuid(id), occurred_at, time_zone: "Europe/Berlin", mood: 3, ...more });
const uuid = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

test("die Beispielantwort entspricht dem Vertrag, und genau sie kommt bei diesen Werten heraus", async () => {
  const example = fixture("read-response");
  expect(matches("ReadResponse", example)).toBe(true);
  for (const { day, metric, source, value } of example.dailyMetrics) await addMetric(PERSON_A, metric, value, { day, source });
  for (const { start, end, phase, source } of example.sleepSegments) await addSegment(PERSON_A, start, end, { phase, source });
  for (const { day, metric, source, value } of example.otherDailyMetrics) await addMetric(PERSON_A, metric, value, { day, source });
  await addWeight(PERSON_A, 80.6, { day: "2026-01-14" });
  await addWeight(PERSON_A, 80.4, {
    note: "Nach dem Sport",
    details: {
      m: { waist: 90.5, arm: 34, hip: 101, chest: 102 }, src: { waist: "tape", arm: "tape", hip: "claude" },
      marks: { hip: [0.2, 0.8, 0.5] }, look: [{ r: "Bauch", s: 2, t: "Etwas schmaler." }],
    },
  });
  await add("weight_profile", { person_id: PERSON_A, height: 180, age: 30, goal: 79, goal_is_normal: false });
  for (const { values, timeZone, ...group } of example.healthValues) for (const value of values) await add("health_values", { person_id: PERSON_A, ...group, time_zone: timeZone, ...value });
  const field = example.diaryFields[0];
  await add("entry_fields", { person_id: PERSON_A, id: field.id, name: field.name, type: field.type, created_at: field.createdAt });
  const entry = example.diaryEntries[0];
  await add("entries", { person_id: PERSON_A, id: entry.id, occurred_at: entry.occurredAt, time_zone: entry.timeZone, mood: 4, energy: 3, caffeine_mg: 80, meditation_minutes: 10, note: entry.note, custom: entry.custom });
  const habit = example.habits[0];
  await add("habits", { person_id: PERSON_A, id: habit.id, name: habit.name, weekly_goal: habit.weeklyGoal, created_at: habit.createdAt });
  for (const { habitId, day } of example.habitChecks) await add("habit_checks", { person_id: PERSON_A, habit_id: habitId, day });
  for (const { saturatedFat, ...food } of example.foods) await add("foods", { person_id: PERSON_A, saturated_fat: saturatedFat, ...food });
  for (const { id, occurredAt, timeZone, name, amount, unit, water, recipe, recipeLogId, saturatedFat, kcal, fat, carbohydrates, sugars, fiber, protein, salt } of example.foodLog) {
    await add("food_log", { person_id: PERSON_A, id, occurred_at: occurredAt, time_zone: timeZone, name, amount, unit, water, recipe, recipe_log: recipeLogId, saturated_fat: saturatedFat, kcal, fat, carbohydrates, sugars, fiber, protein, salt });
  }
  await add("nutrition_goals", { person_id: PERSON_A, ...example.nutritionGoals });
  for (const { id, name, portions, createdAt, ingredients } of example.recipes) {
    await add("recipes", { person_id: PERSON_A, id, name, portions, created_at: createdAt });
    for (const [position, { saturatedFat, ...item }] of ingredients.entries()) await add("recipe_items", { person_id: PERSON_A, recipe_id: id, id: uuid(900 + position), position, saturated_fat: saturatedFat, ...item });
  }
  for (const { createdAt, ...item } of example.shoppingItems) await add("shopping_items", { person_id: PERSON_A, created_at: createdAt, ...item });
  await add("settings", { person_id: PERSON_A, watch: example.settings.watch });
  await add("reminders", { person_id: PERSON_A, remind_at: example.settings.reminder.time, time_zone: example.settings.reminder.timeZone });
  expect(await read("2026-01-14", "2026-01-15")).toEqual(example);
});

test("ohne Werte sind die Listen leer, und das Ziel fehlt", async () => {
  expect(await read()).toEqual({
    schemaVersion: 1, from: DAY, to: DAY, dailyMetrics: [], sleepSegments: [], weightEntries: [], weightGoal: null,
    otherDailyMetrics: [], healthValues: [], weightDetails: [], weightProfile: null, diaryEntries: [], diaryFields: [], habits: [], habitChecks: [], foods: [], foodLog: [], nutritionGoals: null, recipes: [], shoppingItems: [], settings: { watch: null, reminder: null },
  });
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

/**
 * Welche Spalte jeder Tabelle der Lesezugang herausgibt, mit je einem Wert für beide Personen. Der Name in der Antwort ist
 * derselbe in camelCase, sonst steht er dabei. Fehlt hier etwas Neues, scheitert der nächste Test.
 */
const GIVEN: Record<string, Record<string, [unknown, unknown, name?: string]>> = {
  daily_metrics: { day: [DAY, "2026-01-14"], metric: ["steps", "resting_hr"], source: ["garmin", "apple"], value: [5000, 61] },
  sleep_segments: {
    start_at: ["2026-01-15T00:00:00.000Z", "2026-01-14T01:00:00.000Z", "start"], end_at: ["2026-01-15T02:00:00.000Z", "2026-01-14T03:00:00.000Z", "end"],
    phase: ["core", "deep"], source: ["garmin", "apple"],
  },
  health_values: {
    metric: ["heart_rate", "vo2max"], source: ["garmin", "apple"], day: [DAY, "2026-01-14"], hour: [7, 24], samples: [2, 3],
    total: [130, 153], minimum: [60, 50], average: [65, 51], maximum: [70, 52], unit: ["count/min", "ml/kg/min"], time_zone: ["Europe/Berlin", "Europe/London"],
  },
  weight_profile: { height: [181, 172], age: [31, 42], goal: [79, 68], goal_is_normal: [false, true, "goalIsAutomatic"] },
  weight_entries: { day: [DAY, "2026-01-14"], weight: [80.4, 70.3], note: ["Notiz zum Wiegen A", "Notiz zum Wiegen B"] },
  entry_fields: {
    id: [uuid(11), uuid(12)], name: ["Sauna", "Kopfschmerz"], type: ["boolean", "number"],
    created_at: ["2026-01-01T08:00:00.000Z", "2026-01-02T08:00:00.000Z"], archived_at: ["2026-01-03T08:00:00.000Z", "2026-01-04T08:00:00.000Z"],
  },
  entries: {
    id: [uuid(21), uuid(22)], occurred_at: ["2026-01-15T07:30:00.000Z", "2026-01-14T06:20:00.000Z"], time_zone: ["Europe/Berlin", "Europe/London"],
    mood: [4, 2], energy: [3, 1], stress: [5, 2], caffeine_mg: [80, 95], alcohol_drinks: [1.5, 2.5], breathing_minutes: [6, 7], meditation_minutes: [10, 12],
    note: ["Tagebuch A", "Tagebuch B"],
  },
  habits: {
    id: [uuid(31), uuid(32)], name: ["Dehnen", "Lesen"], symbol: ["check", "book"], weekly_goal: [3, 7],
    created_at: ["2026-01-05T08:00:00.000Z", "2026-01-06T08:00:00.000Z"], archived_at: ["2026-01-07T08:00:00.000Z", "2026-01-08T08:00:00.000Z"],
  },
  habit_checks: { habit_id: [uuid(31), uuid(32)], day: [DAY, "2026-01-14"] },
  foods: {
    id: [uuid(41), uuid(42)], code: ["2001234567893", "2001234567894"], name: ["Hafermüsli", "Linsensuppe"], brand: ["Marke A", "Marke B"], unit: ["g", "ml"],
    kcal: [372.5, 61.5], fat: [7.1, 1.2], saturated_fat: [1.3, 0.2], carbohydrates: [58.7, 8.4], sugars: [1.1, 0.7], fiber: [10.2, 2.4], protein: [13.5, 4.6], salt: [0.02, 0.9],
  },
  food_log: {
    id: [uuid(51), uuid(52)], occurred_at: ["2026-01-15T11:30:00.000Z", "2026-01-14T12:20:00.000Z"], time_zone: ["Europe/Berlin", "Europe/London"],
    name: ["Reis", "Nudeln"], amount: [150.5, 90], unit: ["g", "ml"], water: [false, false], recipe: ["Porridge", "Gemüsecurry"], recipe_log: [uuid(71), uuid(72), "recipeLogId"],
    kcal: [351.5, 142.5], fat: [0.6, 1.9], saturated_fat: [0.3, 0.8], carbohydrates: [78.1, 25.3], sugars: [0.4, 1.7], fiber: [1.4, 3.1], protein: [7.4, 5.3], salt: [0.03, 0.8],
  },
  nutrition_goals: { kcal: [2200, 2500], protein: [120, 140], fat: [70, 90], carbohydrates: [250, 300], water: [2000, 2500] },
  recipes: { id: [uuid(61), uuid(62)], name: ["Porridge", "Gemüsecurry"], portions: [2, 4], created_at: ["2026-01-09T08:00:00.000Z", "2026-01-10T08:00:00.000Z"] },
  // Eine Zutat steht in ihrem Rezept, dessen Kennung ist recipe_id.
  recipe_items: {
    recipe_id: [uuid(61), uuid(62), "id"], name: ["Haferflocken", "Kichererbsen"], amount: [80.5, 240], unit: ["g", "ml"],
    kcal: [389.4, 364.3], fat: [6.9, 6.1], saturated_fat: [1.2, 0.6], carbohydrates: [58.1, 61.3], sugars: [1.3, 2.9], fiber: [9.7, 12.2], protein: [13.4, 19.1], salt: [0.04, 0.05],
  },
  shopping_items: {
    id: [uuid(81), uuid(82)], name: ["Mehl", "Milch"], amount: [500, 1000.5], unit: ["g", "ml"], done: [true, false],
    created_at: ["2026-01-11T08:00:00.000Z", "2026-01-12T08:00:00.000Z"],
  },
  settings: { watch: ["garmin", "apple"] },
  reminders: { remind_at: ["20:00", "21:15", "time"], time_zone: ["Europe/Berlin", "Europe/London"] },
};
const allFor = (reason: string, columns: string[]) => Object.fromEntries(columns.map((column) => [column, reason]));
/** Was der Lesezugang nicht herausgibt, und warum. */
const LEFT_OUT: Record<string, Record<string, string>> = {
  ingest_keys: allFor("Schlüssel und Prüfsummen", ["key_hash", "created_at", "revoked_at"]),
  read_keys: allFor("Schlüssel und Prüfsummen", ["key_hash", "created_at", "revoked_at", "last_read_at", "window_start", "window_count"]),
  push_devices: allFor("Adressen der Geräte, damit ließen sich Mitteilungen schicken", ["id", "endpoint", "created_at"]),
  sync_runs: allFor("nur Technik: wann der Kurzbefehl gesendet hat", ["id", "received_at", "accepted_count", "rejected_count"]),
  health_requests: allFor("nur Technik: wonach der Server den Kurzbefehl gefragt hat", ["metric", "day", "asked_at", "answered_at", "misses"]),
  weight_photos: allFor("Fotos bleiben draußen, entschieden von Leandro am 26.12.2026", ["id", "created_at", "content"]),
  daily_metrics: { time_zone: "der Tag steht schon fest", updated_at: "nur Technik" },
  sleep_segments: { time_zone: "der Tag des Aufwachens steht schon fest", updated_at: "nur Technik" },
  health_values: { updated_at: "nur Technik" },
  weight_entries: { details: "Fotos fehlen, den Rest prüft „Umfänge, Messlinien und Einschätzung“" },
  entries: { custom: "ist dabei, der eigene Test ist „Tagebuch“", created_at: "nur Technik, wann es passiert ist, steht in occurred_at" },
  foods: { created_at: "nur Technik" },
  food_log: { created_at: "nur Technik, wann es gegessen wurde, steht in occurred_at" },
  recipe_items: { id: "nur Technik, die Zutat steht in ihrem Rezept", position: "steckt in der Reihenfolge von ingredients" },
  workouts: allFor("neu mit 4.2, kommt dazu, sobald beide der Änderung am Vertrag zugestimmt haben", ["id", "started_at", "time_zone", "seconds", "name", "program", "goal", "kcal", "sets", "created_at"]),
  reminders: { last_day: "nur Technik: wann zuletzt erinnert wurde" },
};

test("jede Tabelle und jede Spalte gehört zum Lesezugang oder fehlt mit Grund", async () => {
  const { rows } = await db.query<{ table: string; column: string }>("select table_name as table, column_name as column from information_schema.columns where table_schema = 'public'");
  const forgotten = rows.filter(({ table, column }) => column !== "person_id" && !GIVEN[table]?.[column] && !LEFT_OUT[table]?.[column])
    .map(({ table, column }) => `${table}.${column}`);
  expect(forgotten, "Neu dazugekommen: in read_values, im Vertrag und in GIVEN eintragen, oder in LEFT_OUT mit Grund").toEqual([]);
});

/** Jeder einzelne Wert der Antwort als „name=wert“. */
function leaves(value: unknown, name = ""): string[] {
  if (typeof value !== "object" || value === null) return [`${name}=${JSON.stringify(value)}`];
  return Object.entries(value).flatMap(([key, inner]) => leaves(inner, Array.isArray(value) ? name : key));
}
const camel = (column: string) => column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

test("jeder Schlüssel liefert alles von seiner Person und nichts vom anderen", async () => {
  const people = [PERSON_A, PERSON_B];
  // Diese Spalten sind Pflicht, stehen aber nicht in der Antwort.
  const needed: Record<string, Row> = { daily_metrics: { time_zone: "Europe/Berlin" }, sleep_segments: { time_zone: "Europe/Berlin" }, recipe_items: { id: uuid(900), position: 0 } };
  for (const [at, person_id] of people.entries()) {
    for (const [table, columns] of Object.entries(GIVEN)) {
      await add(table, { person_id, ...needed[table], ...Object.fromEntries(Object.entries(columns).map(([column, values]) => [column, values[at]])) });
    }
  }
  const answers = [new Set(leaves(await read("2026-01-14", DAY))), new Set(leaves(await read("2026-01-14", DAY, KEY_B)))];
  for (const [table, columns] of Object.entries(GIVEN)) {
    for (const [column, values] of Object.entries(columns)) {
      const name = values[2] ?? (column === "goal" ? "weightGoal" : camel(column));
      for (const at of [0, 1]) {
        const [own, foreign] = [values[at], values[1 - at]].map((value) => `${name}=${JSON.stringify(value)}`);
        expect(answers[at]!.has(own!), `${table}.${column} fehlt: ${own}`).toBe(true);
        if (own !== foreign) expect(answers[at]!.has(foreign!), `${table}.${column} vom anderen: ${foreign}`).toBe(false);
      }
    }
  }
});

test("auch das Gewicht der Uhr und die Angaben zum Wiegen kommen nur von der eigenen Person und aus dem Zeitraum", async () => {
  for (const [person, more] of [[PERSON_A, 0], [PERSON_B, 1]] as const) {
    for (const [at, day] of ["2026-01-14", DAY, "2026-01-16"].entries()) {
      await addMetric(person, "weight", 60 + 10 * more + at, { day, source: "apple" });
      await addWeight(person, 80, { day, note: `${more}-${day}` });
    }
  }
  for (const [key, value, note] of [[KEY_A, 61, `0-${DAY}`], [KEY_B, 71, `1-${DAY}`]] as const) {
    const body = await read(DAY, DAY, key);
    expect(body.otherDailyMetrics).toEqual([{ day: DAY, metric: "weight", source: "apple", value }]);
    expect(body.weightDetails.map((row: { note: string }) => row.note)).toEqual([note]);
  }
});

test("Schlüssel, Geräte, Fotos und Technisches verlassen die App nie", async () => {
  const photo = "11111111-1111-4111-8111-111111111111";
  await add("weight_photos", { id: photo, person_id: PERSON_A, content: "fotoinhalt" });
  await add("push_devices", { person_id: PERSON_A, endpoint: "https://web.push.apple.com/geraeteadresse" });
  await add("health_requests", { person_id: PERSON_A, metric: "nachgefragt", day: DAY });
  await add("sync_runs", { person_id: PERSON_A, accepted_count: 7654, rejected_count: 0 });
  await addWeight(PERSON_A, 80.4, { details: { photos: { front: photo }, unbekannt: "nichtvorgesehen" } });
  const text = JSON.stringify(await read());
  for (const secret of [photo, "fotoinhalt", "geraeteadresse", "nachgefragt", "7654", "nichtvorgesehen", PERSON_A, KEY_A, hash(KEY_A), hash(SENDING_KEY)]) expect(text).not.toContain(secret);
});

test("Umfänge, Messlinien und Einschätzung: Geschätztes steht getrennt vom Gemessenen", async () => {
  await addWeight(PERSON_A, 80.4, {
    details: {
      m: { waist: 90.5, hip: 101.25, chest: 102.25, arm: "33", extra: 5 },
      src: { waist: "tape", hip: "claude", arm: "tape", extra: "tape" },
      marks: { hip: [0.123, 0.456, 0.789] },
      look: [{ r: "Bauch", s: 1, t: "Text" }],
    },
  });
  const body = await read();
  expect(body.weightEntries).toEqual([{ day: DAY, weight: 80.4, measurements: { waist: 90.5 } }]);
  expect(body.weightDetails).toEqual([{
    day: DAY, note: null,
    otherMeasurements: { hip: { value: 101.25, origin: "photo" }, chest: { value: 102.25, origin: "unknown" } },
    photoLines: { hip: [0.123, 0.456, 0.789] },
    assessments: [{ region: "Bauch", rating: 1, text: "Text" }],
  }]);
});

test("unerwartete Angaben beim Gewicht halten den Abruf nicht auf", async () => {
  await addWeight(PERSON_A, 80.4, { details: { m: "x", src: [], marks: 5, look: { r: "x" } } });
  expect((await read()).weightDetails).toEqual([{ day: DAY, note: null, otherMeasurements: {}, photoLines: {}, assessments: [] }]);
});

test("Einschätzungen in falscher Form fehlen, die übrigen bleiben", async () => {
  await addWeight(PERSON_A, 80.4, { details: { look: [{ r: { a: 1 }, s: 1, t: "x" }, { r: "Bauch", s: "viel", t: "x" }, { r: "Arme", s: 2 }] } });
  expect((await read()).weightDetails[0].assessments).toEqual([{ region: "Arme", rating: 2, text: null }]);
});

test("verdrängte Tageswerte und das Gewicht der Uhr stehen in otherDailyMetrics", async () => {
  await addMetric(PERSON_A, "steps", 100, { source: "apple" });
  await addMetric(PERSON_A, "steps", 200, { source: "manual" });
  await addMetric(PERSON_A, "weight", 66.6, { source: "apple" });
  const body = await read();
  expect(body.dailyMetrics).toEqual([{ day: DAY, metric: "steps", source: "manual", value: 200 }]);
  expect(body.otherDailyMetrics).toEqual([{ day: DAY, metric: "steps", source: "apple", value: 100 }, { day: DAY, metric: "weight", source: "apple", value: 66.6 }]);
});

describe("Tagebuch", () => {
  const ids = async (from: string, to = from) => (await read(from, to)).diaryEntries.map(({ id }: { id: string }) => id);

  test("ein Eintrag zählt zum Tag an seinem Ort, an beiden Rändern der Welt", async () => {
    await addEntry(1, "2026-01-14T23:30:00Z"); // Berlin: schon der 15.
    await addEntry(2, "2026-01-15T23:30:00Z"); // Berlin: schon der 16.
    await addEntry(3, "2026-01-14T10:00:00Z", { time_zone: "Pacific/Kiritimati" }); // 14 Stunden voraus: der 15.
    await addEntry(4, "2026-01-16T10:30:00Z", { time_zone: "Pacific/Pago_Pago" }); // 11 Stunden zurück: noch der 15.
    expect(await ids(DAY)).toEqual([uuid(3), uuid(1), uuid(4)]);
    expect((await read()).diaryEntries.map(({ day }: { day: string }) => day)).toEqual([DAY, DAY, DAY]);
    expect(await ids("2026-01-16")).toEqual([uuid(2)]);
  });

  test("am Tag der Zeitumstellung stimmen beide Ränder", async () => {
    await addEntry(1, "2026-03-28T23:00:00Z"); // 0 Uhr Winterzeit am 29.
    await addEntry(2, "2026-03-29T21:59:00Z"); // 23:59 Uhr Sommerzeit am 29.
    await addEntry(3, "2026-03-29T22:00:00Z"); // 0 Uhr am 30.
    expect(await ids("2026-03-29")).toEqual([uuid(1), uuid(2)]);
  });

  test("eine unbekannte Zeitzone hält den Abruf nicht auf, dann gilt UTC", async () => {
    await addEntry(1, "2026-01-15T23:30:00Z", { time_zone: "Mond/Krater" });
    expect(await ids(DAY)).toEqual([uuid(1)]);
  });

  test("eigene Felder stehen mit Kennung und Wert dabei", async () => {
    await addEntry(1, "2026-01-15T07:00:00Z", { custom: { [uuid(5)]: 2.5, [uuid(6)]: false } });
    expect((await read()).diaryEntries[0].custom).toEqual({ [uuid(5)]: 2.5, [uuid(6)]: false });
  });

  test("eigene Felder in falscher Form fehlen", async () => {
    await addEntry(1, "2026-01-15T07:00:00Z", { custom: { [uuid(5)]: 2.5, [uuid(6)]: "Text", [uuid(7)]: { a: 1 }, [uuid(8)]: null } });
    expect((await read()).diaryEntries[0].custom).toEqual({ [uuid(5)]: 2.5 });
  });

  test("am letzten Tag des Kalenders stört ein Eintrag aus dem Jahr 10000 nicht", async () => {
    await addEntry(1, "9999-12-31T12:00:00Z");
    await db.query("insert into entries (person_id, id, occurred_at, time_zone, mood) values ($1, $2, timestamptz '10000-01-01 00:30:00+00', 'Europe/Berlin', 3)", [PERSON_A, uuid(2)]);
    expect(await ids("9999-12-31")).toEqual([uuid(1)]);
  });
});

test("Gegessenes zählt zum Tag an seinem Ort", async () => {
  const log = (id: number, occurred_at: string, time_zone = "Europe/Berlin") => add("food_log", { person_id: PERSON_A, id: uuid(id), occurred_at, time_zone, name: "Reis", amount: 100 });
  await log(1, "2026-01-14T22:59:00Z"); // 23:59 Uhr am 14.
  await log(2, "2026-01-14T23:00:00Z"); // 0 Uhr am 15.
  await log(3, "2026-01-15T23:00:00Z"); // 0 Uhr am 16.
  await log(4, "2026-01-14T10:00:00Z", "Pacific/Kiritimati"); // 14 Stunden voraus: der 15.
  await log(5, "2026-01-16T11:59:00Z", "Etc/GMT+12"); // 12 Stunden zurück: noch der 15.
  expect((await read()).foodLog.map(({ id }: { id: string }) => id)).toEqual([uuid(4), uuid(2), uuid(5)]);
});

test("Gewohnheiten, Felder, Lebensmittel, Rezepte und die Einkaufsliste kommen immer alle, Haken nur aus dem Zeitraum", async () => {
  await add("habits", { person_id: PERSON_A, id: uuid(1), name: "Dehnen", weekly_goal: 3, archived_at: "2025-01-01T00:00:00Z" });
  await add("entry_fields", { person_id: PERSON_A, id: uuid(2), name: "Sauna", type: "boolean", archived_at: "2025-01-01T00:00:00Z" });
  await add("foods", { person_id: PERSON_A, id: uuid(3), name: "Hafermüsli" });
  await add("recipes", { person_id: PERSON_A, id: uuid(4), name: "Porridge", created_at: "2025-01-01T00:00:00Z" });
  await add("shopping_items", { person_id: PERSON_A, id: uuid(5), name: "Milch", created_at: "2025-01-01T00:00:00Z" });
  for (const day of ["2026-01-13", "2026-01-14", "2026-01-15", "2026-01-16"]) await add("habit_checks", { person_id: PERSON_A, habit_id: uuid(1), day });
  const body = await read("2026-01-14", DAY);
  expect([body.habits.length, body.diaryFields.length, body.foods.length, body.recipes.length, body.shoppingItems.length]).toEqual([1, 1, 1, 1, 1]);
  expect(body.recipes[0].ingredients).toEqual([]);
  expect(body.habitChecks).toEqual([{ habitId: uuid(1), day: "2026-01-14" }, { habitId: uuid(1), day: DAY }]);
});

test("Stundenwerte: beide Grenztage zählen, viele Zeilen kommen vollständig und in Reihenfolge", async () => {
  await db.query(`insert into health_values (person_id, metric, source, day, hour, samples, total, minimum, average, maximum, unit, time_zone)
    select $1, metric, 'apple', date '2026-01-13' + n, hour, 1, hour, hour, hour, hour, 'x', 'Europe/Berlin'
    from generate_series(0, 31) n, generate_series(0, 24) hour, unnest(array['heart_rate', 'active_kcal']) metric`, [PERSON_A]);
  const { healthValues } = await read("2026-01-14", "2026-02-12");
  expect(healthValues).toHaveLength(60);
  expect([healthValues[0].day, healthValues[0].metric, healthValues[1].metric, healthValues[59].day]).toEqual(["2026-01-14", "active_kcal", "heart_rate", "2026-02-12"]);
  for (const { values } of healthValues) expect(values.map(({ hour }: { hour: number }) => hour)).toEqual(Array.from({ length: 25 }, (_, hour) => hour));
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
