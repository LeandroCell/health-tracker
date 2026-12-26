import { describe, expect, test } from "vitest";
import { aboutMg, courseOf, left, nextTime } from "../../tagebuch/koffein";

// Erfundene Getränke. Im Januar liegt Berlin eine Stunde vor UTC.
const BERLIN = "Europe/Berlin";
const at = (time: string) => Date.parse(`${time}Z`);
const EIGHT = { at: at("2026-01-15T07:00:00"), mg: 160 };
const NOON = { at: at("2026-01-15T11:00:00"), mg: 80 };

describe("left", () => {
  test("nach jeder Halbwertszeit ist noch die Hälfte da", () => {
    expect([0, 4, 8, 12].map((hours) => left([EIGHT], EIGHT.at + hours * 3_600_000, 4))).toEqual([160, 80, 40, 20]);
  });

  test("mehrere Getränke zählen zusammen, jedes ab seiner Uhrzeit", () => {
    expect(left([EIGHT, NOON], NOON.at - 1, 4)).toBeCloseTo(80, 3);
    expect(left([EIGHT, NOON], NOON.at, 4)).toBe(160);
    expect(left([], NOON.at, 4)).toBe(0);
  });
});

describe("aboutMg", () => {
  test.each([[0, "unter 5 mg"], [4.9, "unter 5 mg"], [5, "etwa 5 mg"], [82.4, "etwa 80 mg"], [82.6, "etwa 85 mg"], [1234, "etwa 1.235 mg"]])("%s", (mg, text) => {
    expect(aboutMg(mg)).toBe(text);
  });
});

describe("nextTime", () => {
  test("heute, wenn die Uhrzeit noch kommt, sonst morgen", () => {
    expect(nextTime(23 * 60, at("2026-01-15T12:00:00"), BERLIN)).toBe(at("2026-01-15T22:00:00"));
    expect(nextTime(23 * 60, at("2026-01-15T22:00:00"), BERLIN)).toBe(at("2026-01-16T22:00:00"));
    expect(nextTime(30, at("2026-01-15T12:00:00"), BERLIN)).toBe(at("2026-01-15T23:30:00"));
  });

  test("in der Nacht der Zeitumstellung gilt die Uhr am Ort", () => {
    // Am 29.03.2026 springt die Uhr von 2 auf 3 Uhr, am 25.10.2026 von 3 zurück auf 2 Uhr.
    expect(nextTime(23 * 60, at("2026-03-29T00:30:00"), BERLIN)).toBe(at("2026-03-29T21:00:00"));
    expect(nextTime(23 * 60, at("2026-10-25T00:30:00"), BERLIN)).toBe(at("2026-10-25T22:00:00"));
  });
});

describe("courseOf", () => {
  const now = at("2026-01-15T14:00:00"); // 15 Uhr in Berlin

  test("jetzt und zur Schlafenszeit, dazu die Spanne von 2 bis 8 Stunden Halbwertszeit", () => {
    // 19 Uhr in Berlin: 11 Stunden nach dem ersten Getränk und 7 nach dem zweiten.
    const course = courseOf([EIGHT, NOON], now, BERLIN, 19 * 60)!;
    expect(course.end).toBe(at("2026-01-15T18:00:00"));
    expect(course.now).toBeCloseTo(left([EIGHT, NOON], now, 4), 6);
    expect(course.atEnd.usual).toBeCloseTo(160 * 0.5 ** (11 / 4) + 80 * 0.5 ** (7 / 4), 6);
    expect(course.atEnd.low).toBeCloseTo(160 * 0.5 ** (11 / 2) + 80 * 0.5 ** (7 / 2), 6);
    expect(course.atEnd.high).toBeCloseTo(160 * 0.5 ** (11 / 8) + 80 * 0.5 ** (7 / 8), 6);
  });

  test("ohne bekannte Schlafenszeit endet der Verlauf um Mitternacht", () => {
    expect(courseOf([NOON], now, BERLIN, null)!.end).toBe(at("2026-01-15T23:00:00"));
  });

  test("die Kurve springt bei jedem Getränk senkrecht nach oben und fällt sonst nur", () => {
    const { points, start, end } = courseOf([EIGHT, NOON], now, BERLIN, 23 * 60)!;
    expect(points[0]!.at).toBe(start);
    expect(points.at(-1)!.at).toBe(end);
    const rises = points.slice(1).flatMap((point, index) => (point.usual > points[index]!.usual ? [{ at: point.at, before: points[index]!.at, by: point.usual - points[index]!.usual }] : []));
    expect(rises).toEqual([{ at: EIGHT.at, before: EIGHT.at, by: 160 }, { at: NOON.at, before: NOON.at, by: expect.closeTo(80, 6) }]);
    for (const { low, usual, high } of points) expect(low <= usual && usual <= high).toBe(true);
  });

  test("zu sehen sind mindestens die letzten sechs Stunden, auch kurz nach der Schlafenszeit", () => {
    const late = at("2026-01-15T22:30:00");
    const course = courseOf([NOON], late, BERLIN, 23 * 60)!;
    expect(course.end).toBe(at("2026-01-16T22:00:00"));
    expect(late - course.start).toBe(6 * 3_600_000);
  });

  test("ist selbst bei langsamem Abbau fast nichts mehr da, gibt es keinen Verlauf", () => {
    expect(courseOf([], now, BERLIN, null)).toBeNull();
    expect(courseOf([{ at: now - 47 * 3_600_000, mg: 200 }], now, BERLIN, null)).toBeNull();
    expect(courseOf([{ at: now - 10 * 3_600_000, mg: 0 }], now, BERLIN, null)).toBeNull();
  });
});
