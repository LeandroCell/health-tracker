import { expect, test } from "vitest";
import { parseCheck, parseHabit, symbols } from "./eingabe";

const ID = "00000000-0000-4000-8000-000000000001";
const draft = { id: ID, name: "Dehnen", symbol: "leaf", goal: 3 };
const habit = (change: object) => parseHabit({ ...draft, ...change });
// Mitten am Tag in Berlin, ein Donnerstag.
const NOW = new Date("2026-01-15T11:00:00Z");
const check = (change: object, now = NOW) => parseCheck({ habitId: ID, day: "2026-01-15", done: true, timeZone: "Europe/Berlin", ...change }, now);
const refused = { error: expect.any(String) };

test("eine Gewohnheit kommt aufgeräumt an", () => {
  expect(habit({ name: "  Ohne \n Handy\0 ins  Bett " })).toEqual({ habit: { id: ID, name: "Ohne Handy ins Bett", symbol: "leaf", weekly_goal: 3 } });
  expect(habit({ name: "ü".repeat(40) })).toMatchObject({ habit: { weekly_goal: 3 } });
  // Ein Emoji ist ein Zeichen, so zählt auch die Datenbank.
  expect(habit({ name: "🧘".repeat(40) })).toMatchObject({ habit: { weekly_goal: 3 } });
});

test.each([[""], ["   "], ["x".repeat(41)], [undefined], [7]])("Name %j wird abgelehnt", (name) => {
  expect(habit({ name })).toEqual(refused);
});

test("das Wochenziel ist eine ganze Zahl von 1 bis 7", () => {
  for (const goal of [1, 7]) expect(habit({ goal })).toMatchObject({ habit: { weekly_goal: goal } });
  for (const goal of [0, 8, 2.5, "3", null, NaN]) expect(habit({ goal }), String(goal)).toEqual(refused);
});

test("nur bekannte Symbole, und jedes passt in die Tabelle", () => {
  for (const symbol of ["gibtsnicht", "toString", "<b>", undefined]) expect(habit({ symbol })).toEqual(refused);
  for (const symbol of Object.keys(symbols)) expect(symbol).toMatch(/^[a-z]{1,20}$/);
});

test("ohne gültige Kennung oder ganz ohne Eingabe gibt es eine Meldung statt eines Absturzes", () => {
  expect(habit({ id: "1" })).toEqual(refused);
  for (const input of [null, undefined, "x", 3]) expect([parseHabit(input), parseCheck(input, NOW)]).toEqual([refused, refused]);
});

test("abhaken geht heute und an den sechs Tagen davor", () => {
  expect(check({})).toEqual({ habitId: ID, day: "2026-01-15", done: true });
  expect(check({ day: "2026-01-09", done: false })).toEqual({ habitId: ID, day: "2026-01-09", done: false });
  for (const day of ["2026-01-08", "2026-01-16", "2025-01-15"]) expect(check({ day }), day).toEqual(refused);
});

test("welcher Tag heute ist, sagt die Zeitzone des Geräts", () => {
  const evening = new Date("2026-01-15T22:30:00Z"); // 23:30 in Berlin, 7:30 am nächsten Tag in Tokio
  expect(check({ day: "2026-01-16", timeZone: "Asia/Tokyo" }, evening)).toMatchObject({ day: "2026-01-16" });
  expect(check({ day: "2026-01-16" }, evening)).toEqual(refused);
});

test("um Mitternacht darf die Uhr des Geräts etwas abweichen", () => {
  expect(check({ day: "2026-01-16" }, new Date("2026-01-15T22:57:00Z"))).toMatchObject({ day: "2026-01-16" });
  expect(check({ day: "2026-01-09" }, new Date("2026-01-15T23:03:00Z"))).toMatchObject({ day: "2026-01-09" });
});

test.each([["timeZone", "Mond/Krater"], ["timeZone", undefined], ["day", "2026-02-30"], ["day", "15.01.2026"], ["day", undefined], ["done", "ja"], ["habitId", "1"]])("%s = %j wird abgelehnt", (key, value) => {
  expect(check({ [key]: value })).toEqual(refused);
});
