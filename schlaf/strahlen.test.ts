import { describe, expect, it } from "vitest";
import { type StoredSegment, phaseNights } from "./phasen";
import { lightOf, piecesOf } from "./strahlen";

const TIME_ZONE = "Europe/Berlin";
/** Eine erfundene Nacht. Die Zeiten sind Minuten nach `start`. */
const night = (start: string, ...pieces: [phase: StoredSegment["phase"], from: number, to: number][]): StoredSegment[] =>
  pieces.map(([phase, from, to]) => ({ start_at: new Date(Date.parse(start) + from * 60_000).toISOString(), end_at: new Date(Date.parse(start) + to * 60_000).toISOString(), phase, source: "apple", time_zone: TIME_ZONE }));
const light = (rows: StoredSegment[], view: "tag" | "woche" | "monat" | "jahr", day = "2026-01-15") =>
  lightOf(phaseNights(rows).values(), { view, day }, "2026-06-01", TIME_ZONE);

describe("lightOf", () => {
  const rows = [
    ...night("2026-01-12T22:00:00Z", ["core", 0, 120], ["deep", 120, 180], ["awake", 180, 185], ["rem", 200, 420]),
    ...night("2026-01-14T23:30:00Z", ["unspecified", 0, 400]),
  ];

  it("setzt jede Nacht an ihren Tag und ihre Uhrzeit", () => {
    const { rays, slots, height, hours, ticks, ...texts } = light(rows, "woche")!;
    expect(texts).toEqual({ title: "2 Nächte", text: "Meist von 0:30 bis 7:10 Uhr" });
    expect([slots, height]).toEqual([7, 9 * 60]);
    expect(rays.map(({ day, slot, from, code }) => [day, slot, from, code])).toEqual([
      ["2026-01-13", 1, 0, "c120d60a5-15r220"], ["2026-01-15", 3, 90, "u400"],
    ]);
    expect(rays.map(({ text }) => text)).toEqual(["23:00 bis 6:00 Uhr, 6:40\u00a0Std., tief 1:00", "0:30 bis 7:10 Uhr, 6:40\u00a0Std."]);
    expect(hours.map(({ text }) => text)).toEqual(["0", "2", "4", "6", "8"]);
    expect(hours[0]!.at).toBeCloseTo(11.11);
    expect(ticks.map(({ text }) => text)).toEqual(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]);
  });

  it("zeigt ein ganzes Jahr mit Monaten und Schalttag", () => {
    const year = light(night("2028-12-30T22:00:00Z", ["core", 0, 60]), "jahr", "2028-02-29")!;
    expect([year.slots, year.rays[0]!.slot, year.title, year.text]).toEqual([366, 365, "1 Nacht", "Von 23:00 bis 0:00 Uhr"]);
    expect(year.ticks).toHaveLength(12);
  });

  it("lässt eine einzelne Ausnahme das Bild nicht zusammendrücken", () => {
    const usual = Array.from({ length: 60 }, (_, index) => night(new Date(Date.UTC(2026, 0, 2 + index, 22)).toISOString(), ["core", 0, 420])).flat();
    expect(light([...usual, ...night("2026-05-01T06:00:00Z", ["core", 0, 420])], "jahr")!.height).toBe(7 * 60);
    expect(light([...usual.slice(0, 10), ...night("2026-01-20T12:00:00Z", ["core", 0, 420])], "monat")!.height).toBe(7 * 60);
  });

  it("fehlt ohne Phasen, außerhalb des Zeitraums und für einen einzelnen Tag", () => {
    expect(light([], "woche")).toBeNull();
    expect(light(rows, "woche", "2026-02-15")).toBeNull();
    expect(light(rows, "tag")).toBeNull();
  });
});

it("piecesOf liest die Phasen zurück", () => {
  expect(piecesOf("c120-15r5")).toEqual([{ letter: "c", from: 0, to: 120 }, { letter: "-", from: 120, to: 135 }, { letter: "r", from: 135, to: 140 }]);
});
