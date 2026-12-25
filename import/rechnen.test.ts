import { describe, expect, it } from "vitest";
import { type Origin, phone, record, watch, xml } from "../tests/support/export";
import { readExport } from "./lesen";

// Alle Werte sind erfunden. Uhrzeiten am 15. Januar, wenn nichts anderes dasteht.
const read = (records: string[], exported?: string) => readExport(new Blob([xml(records, exported)]));
const at = (time: string, day = "2026-01-15", offset = "+0100") => `${day} ${time.length === 5 ? `${time}:00` : time} ${offset}`;
const steps = (from: string, to: string, value: number, origin?: Origin) => record("steps", at(from), at(to), value, origin);
const only = async (metric: string, records: string[], exported?: string) =>
  Object.fromEntries((await read(records, exported)).values.filter((entry) => entry.metric === metric).map(({ day, value }) => [day, value]));

describe("Schritte", () => {
  const count = async (...records: string[]) => (await only("steps", records))["2026-01-15"];

  it("zählt denselben Weg nur einmal und nimmt dafür die Uhr", async () => {
    expect(await count(steps("12:00", "12:05", 400), steps("12:00:20", "12:05:20", 450, phone))).toBe(400);
  });

  it("ergänzt das iPhone, solange die Uhr nichts misst, egal in welcher Reihenfolge", async () => {
    const records = [steps("12:00", "12:05", 400), steps("12:20", "12:21", 70, phone), steps("12:22", "12:23", 5, phone), steps("12:40", "12:41", 30)];
    expect(await count(...records)).toBe(505);
    expect(await count(...records.reverse())).toBe(505);
  });

  it("kommt mit nur einem der beiden Geräte aus", async () => {
    expect(await count(steps("12:00", "12:01", 70, phone))).toBe(70);
    expect(await count(steps("12:00", "12:01", 70))).toBe(70);
  });

  it("verlangt 60 Sekunden Abstand zur Uhr, davor und danach", async () => {
    expect(await count(steps("12:00:00", "12:01:40", 10), steps("12:02:39", "12:02:44", 3, phone))).toBe(10);
    expect(await count(steps("12:00:00", "12:01:40", 10), steps("12:02:40", "12:02:45", 3, phone))).toBe(13);
    expect(await count(steps("12:00:00", "12:01:40", 3, phone), steps("12:02:39", "12:02:44", 10))).toBe(10);
    expect(await count(steps("12:00:00", "12:01:40", 3, phone), steps("12:02:40", "12:02:45", 10))).toBe(13);
  });

  it("merkt sich eine lange Messung der Uhr, auch wenn danach eine kurze kam", async () => {
    expect(await count(steps("12:00", "12:30", 10), steps("12:01", "12:02", 1), steps("12:15", "12:16", 3, phone))).toBe(11);
  });

  it("zählt eine doppelt exportierte Messung einmal", async () => {
    expect(await count(steps("12:00", "12:05", 400), steps("12:00", "12:05", 400))).toBe(400);
  });

  it("stimmt bei vielen zufälligen Tagen mit der direkten Rechnung überein", async () => {
    let seed = 7;
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    const clock = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 19);
    for (let round = 0; round < 40; round++) {
      const make = () => Array.from({ length: random(25) }, () => { const start = random(80_000); return { start, end: start + 1 + random(600), value: 1 + random(300) }; });
      const [watches, phones] = [make(), make()];
      const alone = phones.filter((p) => watches.every((w) => p.start - w.end >= 60 || w.start - p.end >= 60));
      const total = [...watches, ...alone].reduce((sum, { value }) => sum + value, 1);
      const list = (samples: typeof watches, origin: Origin) => samples.map(({ start, end, value }) => steps(clock(start), clock(end), value, origin));
      expect(await count(...list(phones, phone), ...list(watches, watch), steps("23:00", "23:01", 1))).toBe(total);
    }
  });
});

describe("Schlaf", () => {
  const sleep = (from: string, to: string, phase = "AsleepCore", origin?: Origin) => record("sleep", from, to, phase, origin);

  it("zählt nur Schlafphasen und zum Tag des Aufwachens", async () => {
    expect(await only("sleep_minutes", [
      sleep(at("22:30", "2026-01-14"), at("07:00"), "InBed", phone),
      sleep(at("23:00", "2026-01-14"), at("01:00")),
      sleep(at("01:00"), at("01:20"), "Awake"),
      sleep(at("01:20"), at("03:00"), "AsleepDeep"),
      sleep(at("03:00"), at("04:30"), "AsleepREM"),
      sleep(at("14:00"), at("14:20"), "AsleepUnspecified"),
      sleep(at("18:00"), at("18:30"), "Asleep"),
    ])).toEqual({ "2026-01-15": 330, "2026-01-16": 30 });
  });

  it("zählt Überschneidungen einmal", async () => {
    expect(await only("sleep_minutes", [sleep(at("01:00"), at("03:00")), sleep(at("02:00"), at("04:00"), "Asleep", phone), sleep(at("01:30"), at("01:40"))])).toEqual({ "2026-01-15": 180 });
  });

  it("rechnet in den Nächten der Zeitumstellung richtig", async () => {
    expect(await only("sleep_minutes", [
      sleep(at("23:00", "2025-10-25", "+0200"), at("07:00", "2025-10-26")),
      sleep(at("23:00", "2025-03-29"), at("07:00", "2025-03-30", "+0200")),
    ])).toEqual({ "2025-10-26": 540, "2025-03-30": 420 });
  });
});

describe("Schlafphasen", () => {
  const sleep = (from: string, to: string, phase = "AsleepCore", origin?: Origin) => record("sleep", from, to, phase, origin);
  const nights = async (records: string[], exported?: string) => (await read(records, exported)).nights;

  it("ordnet jede Phase der Nacht zu, in der man aufwacht", async () => {
    expect(await nights([
      sleep(at("22:30", "2026-01-14"), at("07:00"), "InBed", phone),
      sleep(at("01:20"), at("03:00"), "AsleepDeep"), sleep(at("23:00", "2026-01-14"), at("01:00")), sleep(at("01:00"), at("01:20"), "Awake"),
      sleep(at("03:00"), at("04:30"), "AsleepREM"), sleep(at("18:00"), at("18:30"), "Asleep"),
    ])).toEqual([
      { day: "2026-01-15", segments: [
        { start: "2026-01-14T22:00:00.000Z", end: "2026-01-15T00:00:00.000Z", phase: "core" },
        { start: "2026-01-15T00:00:00.000Z", end: "2026-01-15T00:20:00.000Z", phase: "awake" },
        { start: "2026-01-15T00:20:00.000Z", end: "2026-01-15T02:00:00.000Z", phase: "deep" },
        { start: "2026-01-15T02:00:00.000Z", end: "2026-01-15T03:30:00.000Z", phase: "rem" },
      ] },
      { day: "2026-01-16", segments: [{ start: "2026-01-15T17:00:00.000Z", end: "2026-01-15T17:30:00.000Z", phase: "unspecified" }] },
    ]);
  });

  it("nimmt bei gleichem Beginn die längere Phase und lässt andere Apps weg", async () => {
    const [night, ...others] = await nights([
      sleep(at("01:00"), at("02:00")), sleep(at("01:00"), at("03:00")), sleep(at("01:00"), at("03:00")), sleep(at("04:00"), at("04:00"), "Awake"),
      sleep(at("01:00"), at("09:00"), "AsleepDeep", { name: "Schlaf-App", device: "none" }),
    ]);
    expect(night!.segments).toEqual([{ start: "2026-01-15T00:00:00.000Z", end: "2026-01-15T02:00:00.000Z", phase: "core" }]);
    expect(others).toEqual([]);
  });

  it("lässt Nächte ohne Schlaf und den Tag des Exports weg", async () => {
    expect((await nights([
      sleep(at("01:00"), at("02:00")), sleep(at("01:00", "2026-01-16"), at("02:00", "2026-01-16"), "Awake"), sleep(at("01:00", "2026-01-17"), at("02:00", "2026-01-17")),
    ], "2026-01-17 09:00:00 +0100")).map(({ day }) => day)).toEqual(["2026-01-15"]);
  });
});

describe("Ruhepuls und HRV", () => {
  it("nimmt den Schnitt des Tages", async () => {
    const { values } = await read([
      record("hrv", at("03:00"), at("03:01"), 40), record("hrv", at("09:00"), at("09:01"), 55), record("hrv", at("21:00"), at("21:01"), 61.3),
      record("pulse", at("00:00"), at("23:00"), 52),
    ]);
    expect(values).toEqual([{ day: "2026-01-15", metric: "resting_hr", value: 52 }, { day: "2026-01-15", metric: "hrv_sdnn", value: 52.1 }]);
  });
});

describe("Tage und Quellen", () => {
  it("rechnet jeden Tag nach deutscher Zeit, auch bei anderem Abstand im Export", async () => {
    expect(await only("steps", [
      record("steps", at("23:59", "2025-07-01", "+0200"), at("23:59:30", "2025-07-01", "+0200"), 10),
      record("steps", at("22:30", "2025-07-01", "+0000"), at("22:31", "2025-07-01", "+0000"), 5),
      record("steps", at("23:30", "2025-12-31", "+0000"), at("23:31", "2025-12-31", "+0000"), 7),
    ])).toEqual({ "2025-07-01": 10, "2025-07-02": 5, "2026-01-01": 7 });
  });

  it("lässt den Tag des Exports weg, weil er noch nicht vorbei ist", async () => {
    const found = await read([steps("12:00", "12:01", 70), record("steps", at("08:00", "2026-01-16"), at("08:01", "2026-01-16"), 5)], "2026-01-16 09:00:00 +0100");
    expect(found.values).toEqual([{ day: "2026-01-15", metric: "steps", value: 70 }]);
    expect([found.from, found.to]).toEqual(["2026-01-15", "2026-01-15"]);
  });

  it("zählt andere Apps nicht mit, nennt sie aber", async () => {
    const found = await read([steps("12:00", "12:01", 70), steps("15:00", "15:01", 900, { name: "Lauf & Spaß", device: "none" }), record("heart", at("10:00"), at("10:00"), 80, { name: "Puls-App", device: "none" })]);
    expect(found.values).toEqual([{ day: "2026-01-15", metric: "steps", value: 70 }]);
    expect(found).toMatchObject({ counted: ["Apple\u00a0Watch von Test"], ignored: ["Lauf & Spaß"] });
  });

  it("erkennt eine umbenannte Uhr, auch wenn das Gerät nur bei manchen Werten steht", async () => {
    const found = await read([record("pulse", at("00:00"), at("23:00"), 52, { name: "Meine Uhr", device: "none" }), steps("12:00", "12:01", 70, { name: "Meine Uhr", device: "watch" })]);
    expect(found.values).toHaveLength(2);
    expect(found.ignored).toEqual([]);
  });

  it("speichert fehlende Werte nie als 0", async () => {
    const found = await read([steps("12:00", "12:01", 0), record("pulse", at("00:00"), at("23:00"), "kaputt"), record("hrv", "irgendwann", at("23:00"), 50), record("hrv", at("03:00"), at("03:01"), 50)]);
    expect(found.values).toEqual([{ day: "2026-01-15", metric: "hrv_sdnn", value: 50 }]);
    expect(found.days).toEqual({ steps: 0, resting_hr: 0, hrv_sdnn: 1, sleep_minutes: 0 });
  });
});
