import { describe, expect, it } from "vitest";
import { build } from "./health-lesen.mjs";
import { run, type Sample } from "./nachbau";

// Alle Werte sind erfunden. Zeiten in Sekunden nach 12 Uhr am 15. Januar.
const noon = +new Date(2026, 0, 15, 12);
const now = new Date(2026, 0, 16, 9);
const make = (source: string) => (start: number, seconds: number, value: number): Sample =>
  ({ type: "Steps", source, value, start: new Date(noon + start * 1000), end: new Date(noon + (start + seconds) * 1000) });
const watch = make("Apple Watch von Test");
const phone = make("iPhone von Test");
const other: Sample[] = ["Resting Heart Rate", "Heart Rate Variability", "Sleep"].map((type) =>
  ({ ...watch(0, 60, 60), type, value: type === "Sleep" ? "Kern" : 60 }));
const count = (...samples: Sample[]) => {
  const { shown, stopped } = run(build(), { now, samples: [...samples, ...other] });
  expect(stopped).toBe("");
  return Number(shown.match(/Schritte: (.*)/)![1]);
};

describe("Schritte von Uhr und iPhone", () => {
  it("zählt denselben Weg nur einmal und nimmt dafür die Uhr", () => {
    expect(count(watch(0, 300, 400), phone(20, 300, 450))).toBe(400);
  });

  it("ergänzt das iPhone, solange die Uhr nichts misst", () => {
    expect(count(watch(0, 300, 400), phone(1000, 60, 70), phone(1100, 60, 5), watch(2000, 60, 30))).toBe(505);
    expect(count(phone(0, 60, 70), watch(1000, 60, 30), phone(5000, 60, 8))).toBe(108);
  });

  it("kommt mit nur einem der beiden Geräte aus", () => {
    expect(count(phone(0, 60, 70), phone(500, 60, 5))).toBe(75);
    expect(count(watch(0, 60, 70), watch(500, 60, 5))).toBe(75);
  });

  it("verlangt 60 Sekunden Abstand zur Uhr, davor und danach", () => {
    expect(count(watch(0, 100, 10), phone(159, 5, 3))).toBe(10);
    expect(count(watch(0, 100, 10), phone(160, 5, 3))).toBe(13);
    expect(count(phone(0, 100, 3), watch(159, 5, 10))).toBe(10);
    expect(count(phone(0, 100, 3), watch(160, 5, 10))).toBe(13);
  });

  it("merkt sich eine lange Messung der Uhr, auch wenn danach eine kurze kam", () => {
    expect(count(watch(0, 1000, 10), watch(50, 5, 1), phone(500, 5, 3))).toBe(11);
  });

  it("stimmt bei vielen zufälligen Tagen mit der direkten Rechnung überein", () => {
    let seed = 7;
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    for (let day = 0; day < 40; day++) {
      const list = (create: typeof watch) => Array.from({ length: random(25) }, () => create(random(30000), 1 + random(600), 1 + random(300)));
      const watches = list(watch);
      const phones = list(phone);
      const alone = phones.filter((p) => watches.every((w) => +p.start - +w.end >= 60_000 || +w.start - +p.end >= 60_000));
      expect(count(...phones, ...watches, watch(40000, 1, 1))).toBe([...watches, ...alone].reduce((sum, s) => sum + Number(s.value), 1));
    }
  });
});
