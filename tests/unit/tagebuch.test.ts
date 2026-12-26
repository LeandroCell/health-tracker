import { expect, test } from "vitest";
import { type Draft, type Field, describeEntry, parseEntry, parseField, stepped } from "../../tagebuch/eintrag";
import { isTimeZone, localTime, toInstant } from "../../tagebuch/zeit";

const ID = "00000000-0000-4000-8000-0000000000f0";
const SAUNA = "00000000-0000-4000-8000-0000000000f1";
const TEMPERATURE = "00000000-0000-4000-8000-0000000000f2";
const fields: Field[] = [
  { id: SAUNA, name: "Sauna", type: "boolean", archived: false },
  { id: TEMPERATURE, name: "Temperatur", type: "number", archived: true },
];
const NOW = new Date("2026-01-15T07:05:30Z");
const draft: Draft = { id: ID, local: null, before: null, timeZone: "Europe/Berlin", mood: null, energy: null, stress: null, caffeine: "", alcohol: "", breathing: "", meditation: "", note: "", custom: {} };
const parse = (change: object) => parseEntry({ ...draft, ...change }, fields, NOW);

test("alles ausgefüllt", () => {
  expect(parse({ mood: 4, energy: 2, stress: 5, caffeine: "90", alcohol: "0,5", breathing: "5", meditation: "20", note: "  Zeile 1\nZeile 2 ", custom: { [SAUNA]: false, [TEMPERATURE]: "-3,5" } })).toEqual({
    entry: {
      id: ID, occurred_at: NOW.toISOString(), time_zone: "Europe/Berlin", mood: 4, energy: 2, stress: 5, caffeine_mg: 90, alcohol_drinks: 0.5, breathing_minutes: 5, meditation_minutes: 20,
      note: "Zeile 1\nZeile 2", custom: { [SAUNA]: false, [TEMPERATURE]: -3.5 },
    },
  });
});

test("nicht Eingetragenes bleibt leer, eine eingetippte 0 bleibt 0", () => {
  expect(parse({ alcohol: "0" })).toMatchObject({ entry: { mood: null, caffeine_mg: null, alcohol_drinks: 0, breathing_minutes: null, meditation_minutes: null, note: null, custom: {} } });
});

test.each([
  ["nichts eingetragen", {}, "mindestens einen Wert"],
  ["nur Leerzeichen", { note: " \n ", caffeine: " ", custom: { [TEMPERATURE]: " " } }, "mindestens einen Wert"],
  ["Stufe 6", { mood: 6 }, "Stimmung: Wähl"],
  ["halbe Stufe", { energy: 2.5 }, "Energie: Wähl"],
  ["Stufe als Text", { stress: "3" }, "Stress: Wähl"],
  ["Koffein unter 0", { caffeine: "-1" }, "Koffein: Gib eine ganze Zahl von 0 bis 2.000 ein."],
  ["zu viel Koffein", { caffeine: "2001" }, "Koffein"],
  ["halbes Milligramm", { caffeine: "1,5" }, "Koffein"],
  ["Tausenderpunkt", { caffeine: "1.000" }, "Koffein"],
  ["Koffein als Wort", { caffeine: "viel" }, "Koffein"],
  ["zu viel Alkohol", { alcohol: "51" }, "Alkohol"],
  ["null Minuten", { breathing: "0" }, "Atemübung: Gib eine ganze Zahl von 1 bis 240 ein."],
  ["zu viele Minuten", { meditation: "241" }, "Meditation"],
  ["halbe Minute", { breathing: "1,5" }, "Atemübung"],
  ["zu lange Notiz", { note: "x".repeat(2001) }, "Notiz ist zu lang"],
  ["fremdes Feld", { custom: { [ID]: "1" } }, "gibt es nicht mehr"],
  ["Text statt Ja oder Nein", { custom: { [SAUNA]: "ja" } }, "Sauna: Wähl"],
  ["Ja statt Zahl", { custom: { [TEMPERATURE]: true } }, "Temperatur: Gib"],
  ["falsche Kennung", { id: "1", mood: 3 }, "Lade die Seite neu"],
  ["unbekannte Zeitzone", { mood: 3, timeZone: "Mars/Olympus" }, "Zeitzone"],
  ["Zukunft", { mood: 3, local: "2026-01-15T08:20" }, "Zukunft"],
  ["leeres Datum", { mood: 3, local: "" }, "vollständig"],
  ["Datum, das es nicht gibt", { mood: 3, local: "2025-02-30T08:00" }, "vollständig"],
  ["zweistelliges Jahr", { mood: 3, local: "0026-01-15T08:00" }, "zu weit zurück"],
  ["zu lange her", { mood: 3, local: "1999-01-01T08:00" }, "zu weit zurück"],
])("abgelehnt: %s", (_, change, message) => {
  expect(parse(change)).toEqual({ error: expect.stringContaining(message) });
});

test.each([[null], ["x"], [[]], [{ id: ID, custom: [1], mood: 3, local: null, timeZone: "UTC" }]])("unsinnige Anfrage wird abgelehnt statt abzustürzen: %j", (input) => {
  expect(parseEntry(input, fields, NOW)).toHaveProperty("error");
});

test("zweitausend Zeichen zählen wie in der Datenbank, auch bei Emojis", () => {
  expect(parse({ note: "😀".repeat(2000) })).toHaveProperty("entry");
});

test("eine Uhr, die wenige Minuten vorgeht, stört nicht", () => {
  expect(parse({ mood: 3, local: "2026-01-15T08:09" })).toHaveProperty("entry");
  expect(parse({ mood: 3, local: "2026-01-15T08:11" })).toHaveProperty("error");
});

test("eine geänderte Uhrzeit gilt in der Zeitzone des Eintrags", () => {
  expect(parse({ mood: 3, local: "2026-01-14T23:30", timeZone: "America/New_York" })).toMatchObject({ entry: { occurred_at: "2026-01-15T04:30:00.000Z", time_zone: "America/New_York" } });
});

test("ohne Änderung der Uhrzeit bleibt der Zeitpunkt genau gleich, auch in der doppelten Stunde", () => {
  const before = "2025-10-26T01:30:12.345Z"; // Das zweite Mal 2:30 Uhr.
  expect(parse({ mood: 3, before, local: "2025-10-26T02:30" })).toMatchObject({ entry: { occurred_at: before } });
  expect(parse({ mood: 3, before, local: "2025-10-26T02:31" })).toMatchObject({ entry: { occurred_at: "2025-10-26T00:31:00.000Z" } });
});

test.each([
  ["Winter", "2026-01-15T08:05", "Europe/Berlin", "2026-01-15T07:05:00.000Z"],
  ["Sommer", "2026-07-15T08:05", "Europe/Berlin", "2026-07-15T06:05:00.000Z"],
  ["kurz vor der Umstellung", "2026-03-29T01:59", "Europe/Berlin", "2026-03-29T00:59:00.000Z"],
  ["fehlende Stunde", "2026-03-29T02:30", "Europe/Berlin", "2026-03-29T01:30:00.000Z"],
  ["kurz nach der Umstellung", "2026-03-29T03:00", "Europe/Berlin", "2026-03-29T01:00:00.000Z"],
  ["doppelte Stunde", "2026-10-25T02:30", "Europe/Berlin", "2026-10-25T00:30:00.000Z"],
  ["nach der doppelten Stunde", "2026-10-25T03:00", "Europe/Berlin", "2026-10-25T02:00:00.000Z"],
  ["halbe Stunde Versatz", "2026-01-15T00:00", "Asia/Kolkata", "2026-01-14T18:30:00.000Z"],
])("Zeitpunkt aus der Uhrzeit: %s", (_, local, zone, expected) => {
  expect(toInstant(local, zone)?.toISOString()).toBe(expected);
});

test("Uhrzeit und Zeitpunkt passen zusammen, Mitternacht ist 00:00", () => {
  expect(localTime(new Date("2026-01-14T23:00:00Z"), "Europe/Berlin")).toBe("2026-01-15T00:00");
  expect([isTimeZone("UTC"), isTimeZone("+01:00"), isTimeZone(""), isTimeZone(3)]).toEqual([true, false, false, false]);
});

test("eigenes Feld: Name wird aufgeräumt und geprüft", () => {
  expect(parseField({ id: ID, name: "  Kalte   Dusche ", type: "boolean" })).toEqual({ field: { id: ID, name: "Kalte Dusche", type: "boolean" } });
  expect(parseField({ id: ID, name: " ", type: "number" })).toEqual({ error: "Gib dem Feld einen Namen." });
  expect(parseField({ id: ID, name: "x".repeat(41), type: "number" })).toHaveProperty("error");
  expect(parseField({ id: ID, name: "x", type: "text" })).toHaveProperty("error");
  expect(parseField(null)).toHaveProperty("error");
});

test("Kurzfassung nennt nur Eingetragenes, auch entfernte Felder", () => {
  const values = { mood: 4, energy: null, stress: null, caffeine_mg: 90, alcohol_drinks: 1, breathing_minutes: 5, meditation_minutes: 1, note: "geheim", custom: { [SAUNA]: true, [TEMPERATURE]: 36.6 } };
  expect(describeEntry(values, fields)).toEqual(["Stimmung gut", "Koffein 90 mg", "Alkohol 1 Glas", "Atemübung 5 Minuten", "Meditation 1 Minute", "Sauna ja", "Temperatur 36,6"]);
});

test.each([
  ["", 1, "1"], ["", -1, "0"], ["0", -1, "0"], ["0,5", 1, "1,5"], ["1.25", 1, "2,25"], ["0,5", -1, "0"], ["zwei", 1, "zwei"],
] as const)("ein Glas mehr oder weniger: „%s“ und %i ergibt „%s“", (text, by, result) => expect(stepped(text, by)).toBe(result));
