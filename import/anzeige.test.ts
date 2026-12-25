import { describe, expect, it } from "vitest";
import { compareDays } from "./anzeige";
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
