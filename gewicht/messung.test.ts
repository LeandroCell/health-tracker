import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { parseDay, parseEntry, parseProfile, toEntry } from "./messung";
import { lock, unlock, unlockAll } from "./schloss";

const NOW = new Date("2026-03-10T12:00:00Z");
const ID = "00000000-0000-4000-8000-00000000000a";
const OTHER = "00000000-0000-4000-8000-00000000000b";
// Erfundene Werte.
const entry = { date: "2026-03-09", weight: 80.4, note: " gut ", photos: { front: ID }, m: { waist: 90.5 }, src: { waist: "tape" }, marks: { waist: [0.2, 0.8, 0.5] }, look: [{ r: "Bauch", s: 2, t: "Etwas schmaler." }] };

describe("Messung", () => {
  test("bleibt beim Speichern und Lesen gleich", () => {
    expect(toEntry(parseEntry(entry, NOW))).toEqual({ ...entry, note: "gut" });
  });

  test("lässt Unbekanntes und Ungültiges weg", () => {
    const parsed = parseEntry({ date: "2026-03-09", weight: 80, person_id: ID, photos: { front: "../x", top: ID }, m: { waist: 5, nose: 50 }, src: { waist: "x" }, marks: { waist: [0, 2, 0] }, look: "x" }, NOW);
    expect(parsed).toEqual({ day: "2026-03-09", weight: 80, note: "", details: {} });
  });

  test.each([
    ["kein Gewicht", { weight: undefined }], ["Gewicht als Text", { weight: "80" }], ["zu leicht", { weight: 29 }], ["zu schwer", { weight: 351 }],
    ["Tag gibt es nicht", { date: "2026-02-30" }], ["Tag in anderer Form", { date: "9.3.2026" }], ["Zukunft", { date: "2026-03-12" }], ["vor 2000", { date: "1999-12-31" }],
  ])("wird abgelehnt: %s", (_, wrong) => {
    expect(() => parseEntry({ ...entry, ...wrong }, NOW)).toThrow();
  });

  test("ohne Eingabe entsteht eine Meldung und kein Absturz", () => {
    for (const input of [null, "x", [], 5]) expect(() => parseEntry(input, NOW)).toThrow("Das Datum stimmt nicht.");
    expect(() => parseDay(null)).toThrow("Das Datum stimmt nicht.");
  });
});

test("Profil: nur sinnvolle Werte", () => {
  const profile = { height: 180.5, age: 30, goal: 75, auto: false };
  expect(parseProfile({ ...profile, est: true })).toEqual(profile);
  for (const wrong of [{ height: 100 }, { age: 30.5 }, { age: 13 }, { goal: 0 }, { height: "180" }]) expect(() => parseProfile({ ...profile, ...wrong })).toThrow();
});

describe("Verschlüsselung der Fotos", () => {
  const photo = randomBytes(5000);
  beforeEach(() => vi.stubEnv("FOTO_SCHLUESSEL", randomBytes(32).toString("base64")));
  afterEach(() => vi.unstubAllEnvs());

  test("öffnet genau das, was hineinging, und sieht jedes Mal anders aus", () => {
    const locked = lock(photo, ID);
    expect(unlock(locked, ID).equals(photo)).toBe(true);
    expect(lock(photo, ID)).not.toBe(locked);
    expect(Buffer.from(locked, "base64").includes(photo.subarray(0, 16))).toBe(false);
  });

  test("scheitert mit falschem Schlüssel, unter anderer Kennung und nach einer Änderung", () => {
    const locked = lock(photo, ID);
    expect(() => unlock(locked, OTHER)).toThrow();
    const changed = Buffer.from(locked, "base64");
    changed[40]! ^= 1;
    expect(() => unlock(changed.toString("base64"), ID)).toThrow();
    vi.stubEnv("FOTO_SCHLUESSEL", randomBytes(32).toString("base64"));
    expect(() => unlock(locked, ID)).toThrow();
  });

  test.each(["", "zu-kurz"])("ohne gültigen Schlüssel wird nichts unverschlüsselt gespeichert: „%s“", (key) => {
    vi.stubEnv("FOTO_SCHLUESSEL", key);
    expect(() => lock(photo, ID)).toThrow("Fotos sind noch nicht eingerichtet");
  });

  test("der Download enthält lesbare Fotos und behält, was sich nicht öffnen lässt", () => {
    const list = unlockAll([{ id: ID, content: lock(photo, ID) }, { id: OTHER, content: "kaputt" }]);
    expect(list).toEqual([{ id: ID, content: photo.toString("base64") }, { id: OTHER, content: "kaputt", encrypted: true }]);
  });
});
