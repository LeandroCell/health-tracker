import { describe, expect, it } from "vitest";
import { compareDays, curtainOf } from "./anzeige";
import type { ImportValue } from "./rechnen";

const day = (number: number) => `2026-01-${String(number).padStart(2, "0")}`;

describe("Tage zum Vergleichen", () => {
  it("verteilt fünf Tage über den ganzen Zeitraum und nimmt die mit den meisten Werten", () => {
    const values = Array.from({ length: 30 }, (_, index): ImportValue[] => [
      { day: day(index + 1), metric: "steps", value: 8412 },
      ...(index % 2 ? [{ day: day(index + 1), metric: "sleep_minutes" as const, value: 452 }] : []),
    ]).flat();
    const found = compareDays(values);
    expect(found.map(({ day }) => day)).toEqual([day(4), day(10), day(16), day(22), day(28)]);
    expect(found[0]!.text).toBe("Schlaf 7:32, Schritte 8.412");
  });

  it("kommt mit weniger als fünf Tagen aus", () => {
    expect(compareDays([{ day: day(1), metric: "resting_hr", value: 52 }])).toEqual([{ day: day(1), text: "Ruhepuls 52" }]);
  });
});

describe("curtainOf", () => {
  const night = (day: string, start: string, ...pieces: [phase: "core" | "deep" | "awake", from: number, to: number][]) => ({
    day, segments: pieces.map(([phase, from, to]) => ({ start: new Date(Date.parse(start) + from * 60_000).toISOString(), end: new Date(Date.parse(start) + to * 60_000).toISOString(), phase })),
  });

  it("setzt jede Nacht an ihren Tag und lässt Überschneidungen weg", () => {
    expect(curtainOf([
      night("2026-01-15", "2026-01-14T22:00:00Z", ["core", 0, 60], ["deep", 30, 90], ["awake", 40, 50], ["core", 100, 200]),
      night("2026-01-18", "2026-01-17T23:00:00Z", ["core", 0, 300]),
    ])).toEqual({ slots: 4, height: 305, rays: [{ slot: 0, from: 45, code: "c60d30-10c100" }, { slot: 3, from: 105, code: "c300" }] });
  });

  it("legt bei vielen Jahren mehrere Nächte zusammen, und ohne Nächte gibt es kein Bild", () => {
    const many = Array.from({ length: 1500 }, (_, index) => night(new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10), new Date(Date.UTC(2020, 0, index, 22)).toISOString(), ["core", 0, 420]));
    const { slots, rays } = curtainOf(many)!;
    expect([slots, rays.length, rays.at(-1)!.slot]).toEqual([500, 1500, 499]);
    expect(curtainOf([])).toBeNull();
  });
});
