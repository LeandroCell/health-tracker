import { describe, expect, test } from "vitest";
import { horizonOf, type NightLine } from "./horizont";

const night: NightLine = { from: -30, to: 420, steps: [["core", 0, 200], ["deep", 200, 300], ["awake", 300, 310], ["rem", 310, 450]].map(([phase, from, to]) => ({ phase, from, to }) as NightLine["steps"][number]) };
const morning = (now: number, own: NightLine | null = night) => horizonOf({ part: "morning", now, night: own, events: [] });
const evening = (now: number, events: { at: number; icon: "drop" | "pen" | "wind" }[] = [], own: NightLine | null = night) => horizonOf({ part: "evening", now, night: own, events });
const numbers = (path: string) => path.match(/-?\d+(\.\d+)?/g)!.map(Number);

describe("horizonOf", () => {
  test("Morgens liegt die Nacht unter der Linie und die Sonne darüber, rechts vom Aufwachen", () => {
    const { level, sun, marks, water } = morning(450);
    expect(marks.map(({ text }) => text)).toEqual(["23:30", "7:00"]);
    expect(sun.x).toBeGreaterThan(marks[1]!.x);
    expect(sun.y).toBeLessThan(level);
    expect(Math.max(...numbers(water!))).toBeLessThanOrEqual(1000);
  });
  test("Je tiefer der Schlaf, desto tiefer die Linie", () => {
    const lowest = (phase: "rem" | "core" | "deep") => {
      const { water } = horizonOf({ part: "morning", now: 450, night: { from: 0, to: 100, steps: [{ phase, from: 0, to: 100 }] }, events: [] });
      return Math.max(...numbers(water!).filter((_, index) => index % 2 === 1));
    };
    expect(lowest("rem")).toBeLessThan(lowest("core"));
    expect(lowest("core")).toBeLessThan(lowest("deep"));
  });
  test("Ohne Nacht gibt es weder Uhrzeiten noch Tiefe, die Sonne bleibt", () => {
    const { water, marks, sun } = morning(300, null);
    expect([water, marks]).toEqual([null, []]);
    expect(sun.x).toBeGreaterThan(0);
    expect(sun.x).toBeLessThan(100);
  });
  test("Abends sinkt die Sonne bis Mitternacht, danach ist sie untergegangen", () => {
    const [noon, dusk, late, after] = [evening(840).sun, evening(1200).sun, evening(1439).sun, evening(1600).sun] as const;
    expect(noon.y).toBeLessThan(dusk.y);
    expect(dusk.y).toBeLessThan(late.y);
    expect(late.x).toBeGreaterThan(dusk.x);
    expect(after).toMatchObject({ up: 0 });
    expect(after.x).toBeLessThanOrEqual(100);
  });
  test("Einträge liegen auf dem Bogen, nahe beieinander werden sie einer", () => {
    const { dots, level } = evening(1300, [{ at: 480, icon: "drop" }, { at: 490, icon: "pen" }, { at: 900, icon: "wind" }]);
    expect(dots.map(({ icon, count }) => [icon, count])).toEqual([["drop", 2], ["wind", 1]]);
    for (const { y } of dots) expect(y).toBeLessThan(level);
  });
  test("Ein Eintrag vor dem Aufwachen bleibt im Bild", () => {
    const { dots } = evening(1300, [{ at: 60, icon: "pen" }]);
    expect(dots[0]!.x).toBeGreaterThanOrEqual(0);
  });
  test("Nach einer Reise kann das Aufwachen nach „jetzt“ liegen, die Sonne steht trotzdem nicht davor", () => {
    const { sun, marks } = morning(300);
    expect(sun.x).toBeGreaterThanOrEqual(marks[1]!.x);
  });
});

test("Auf der kleinen Karte bleibt der Bogen in der unteren Hälfte, unter der Schrift", () => {
  for (let now = 430; now < 1440; now += 10) expect(horizonOf({ part: "evening", now, night, events: [], small: true }).sun.y).toBeGreaterThan(55);
});

test("Endet der Schlaf schon vor Mitternacht, stimmen die Uhrzeiten trotzdem", () => {
  const { marks } = horizonOf({ part: "morning", now: 450, night: { from: -240, to: -90, steps: [{ phase: "core", from: 0, to: 150 }] }, events: [] });
  expect(marks.map(({ text }) => text)).toEqual(["20:00", "22:30"]);
});

test("Auch spät am Vormittag bleibt die Sonne unter der Schrift", () => {
  expect(horizonOf({ part: "morning", now: 719, night: { ...night, to: 290 }, events: [] }).sun.y).toBeGreaterThan(33);
});
