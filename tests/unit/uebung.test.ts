import { expect, test } from "vitest";
import { type Session, clockText, phaseAt, sessionAt, toDraft } from "../../tagebuch/uebung";
import { parseEntry } from "../../tagebuch/eintrag";

const START = Date.parse("2026-01-15T07:00:00Z");
const session: Session = { id: "00000000-0000-4000-8000-0000000000e0", kind: "breathing", minutes: 5, startedAt: START, stoppedAt: null };
const after = (seconds: number, change: Partial<Session> = {}) => sessionAt({ ...session, ...change }, START + seconds * 1000);

test.each([
  ["am Anfang", 0, { elapsed: 0, fullMinutes: 0, state: "running" }],
  ["kurz vor einer Minute", 59.9, { elapsed: 59_900, fullMinutes: 0, state: "running" }],
  ["mittendrin", 150, { elapsed: 150_000, fullMinutes: 2, state: "running" }],
  ["genau am Ende", 300, { elapsed: 300_000, fullMinutes: 5, state: "complete" }],
  ["lange danach, etwa nach gesperrtem iPhone", 9000, { elapsed: 300_000, fullMinutes: 5, state: "complete" }],
  ["Uhr zurückgestellt", -60, { elapsed: 0, fullMinutes: 0, state: "running" }],
])("Stand %s", (_, seconds, expected) => {
  expect(after(seconds)).toEqual(expected);
});

test("beendet bleibt beendet: Die Zeit läuft danach nicht weiter", () => {
  expect(after(9000, { stoppedAt: START + 130_000 })).toEqual({ elapsed: 130_000, fullMinutes: 2, state: "stopped" });
});

test("wer erst nach dem Ende auf „Beenden“ tippt, hat alles geschafft", () => {
  expect(after(9000, { stoppedAt: START + 301_000 })).toMatchObject({ fullMinutes: 5, state: "complete" });
});

test("vier Sekunden ein, sechs Sekunden aus", () => {
  expect([0, 3999, 4000, 9999, 10_000, 14_000].map(phaseAt)).toEqual(["in", "in", "out", "out", "in", "out"]);
});

test("Restzeit endet genau bei 0:00", () => {
  expect([300_000, 299_001, 299_000, 60_000, 1, 0].map(clockText)).toEqual(["5:00", "5:00", "4:59", "1:00", "0:01", "0:00"]);
});

test.each([
  ["breathing", { breathing_minutes: 3, meditation_minutes: null }],
  ["meditation", { breathing_minutes: null, meditation_minutes: 3 }],
] as const)("Eintrag für %s: nur die Minuten, mit dem Beginn als Zeitpunkt", (kind, minutes) => {
  const parsed = parseEntry(toDraft({ ...session, kind }, 3, "Europe/Berlin"), [], new Date(START + 200_000));
  expect(parsed).toEqual({
    entry: { id: session.id, occurred_at: "2026-01-15T07:00:00.000Z", time_zone: "Europe/Berlin", mood: null, energy: null, stress: null, caffeine_mg: null, alcohol_drinks: null, note: null, custom: {}, ...minutes },
  });
});

test("in der doppelten Stunde im Herbst bleibt der Zeitpunkt genau", () => {
  const startedAt = Date.parse("2025-10-26T01:30:12.345Z"); // Das zweite Mal 2:30 Uhr.
  expect(parseEntry(toDraft({ ...session, startedAt }, 1, "Europe/Berlin"), [], new Date(START))).toMatchObject({ entry: { occurred_at: "2025-10-26T01:30:12.345Z" } });
});
