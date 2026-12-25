import { describe, expect, test } from "vitest";
import { type DayValue, shiftDay } from "../heute/rechnen";
import { summarize } from "./rechnen";
import { balanceText, binsOf, compareText, moonPath, nightName } from "./texte";

const TODAY = "2026-12-26"; // ein Samstag
const YESTERDAY = "2026-12-25";

/** Nächte an aufeinanderfolgenden Tagen, die letzte steht am Tag `last`. */
const run = (values: (number | null)[], last = YESTERDAY): DayValue[] =>
  values.flatMap((value, index) => (value === null ? [] : [{ day: shiftDay(last, index - values.length + 1), value }]));
const same = (count: number, value = 420) => Array<number>(count).fill(value);

test("ohne Nächte gibt es nichts zu zeigen", () => {
  expect(summarize([], TODAY)).toBeNull();
  expect(summarize(run([400], "2026-12-28"), TODAY)).toBeNull();
});

describe("der Mond", () => {
  test("ist voll, wenn die Nacht so lang war wie sonst, und nie voller", () => {
    expect(summarize(run([...same(14), 420]), TODAY)!.night.share).toBe(1);
    expect(summarize(run([...same(14), 600]), TODAY)!.night.share).toBe(1);
  });

  test("nimmt mit kürzeren Nächten ab", () => {
    const sleep = summarize(run([...same(14), 315]), TODAY)!;
    expect(sleep.night).toMatchObject({ day: YESTERDAY, value: 315, share: 0.75 });
    expect(sleep.compared).toBe("usual");
  });

  test("richtet sich vor 14 Vergleichsnächten nach der längsten Nacht", () => {
    const sleep = summarize(run([...same(12), 480, 360]), TODAY)!;
    expect(sleep).toMatchObject({ compared: "longest", known: 14, night: { share: 0.75 } });
  });

  test("ganz am Anfang ist die erste Nacht die längste", () => {
    expect(summarize(run([300]), TODAY)).toMatchObject({ compared: "longest", known: 1, night: { share: 1 } });
  });

  test.each([[0, "M50 0A50 50 0 0 1 50 100A50 50 0 0 0 50 0"], [0.5, "M50 0A50 50 0 0 1 50 100A0 50 0 0 1 50 0"], [1, "M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0"]])("Umriss bei %d", (share, path) => {
    expect(moonPath(share)).toBe(path);
  });
});

describe("der Kalender", () => {
  test("hat fünf Wochen ab Montag, fehlende Nächte bleiben leer und die Zukunft fehlt", () => {
    const { calendar } = summarize(run([400, null, 420]), TODAY)!;
    expect(calendar).toHaveLength(35);
    expect([calendar[0]!.day, calendar.at(-1)!.day]).toEqual(["2026-11-23", "2026-12-27"]);
    expect(calendar.slice(-5).map(({ day, value, state }) => [day, value, state])).toEqual([
      ["2026-12-23", 400, "night"], ["2026-12-24", null, "missing"], ["2026-12-25", 420, "night"], ["2026-12-26", null, "ahead"], ["2026-12-27", null, "ahead"],
    ]);
  });

  test("Tage vor der ersten Nacht gelten nicht als fehlend", () => {
    const { calendar } = summarize(run([400, 420]), TODAY)!;
    expect(calendar.filter(({ state }) => state === "missing")).toEqual([]);
    expect(calendar.filter(({ state }) => state === "ahead")).toHaveLength(33);
  });

  test("über den Jahreswechsel und beide Zeitumstellungen hinweg fehlt kein Tag", () => {
    for (const last of ["2027-01-03", "2026-03-31", "2026-10-31"]) {
      const { calendar } = summarize(run(same(40), last), last)!;
      calendar.forEach(({ day }, index) => expect(day).toBe(shiftDay(calendar[0]!.day, index)));
    }
  });
});

describe("das Schlafkonto", () => {
  test("zählt sieben Nächte gegen den Schnitt der 30 Nächte davor", () => {
    const { balance } = summarize(run([...same(30), 420, 360, 450, 420, 300, 420, 420]), TODAY)!;
    expect(balance).toMatchObject({ total: -150, nights: 7, average: 420 });
    expect(balance!.changes.map(({ change }) => change)).toEqual([0, -60, 30, 0, -120, 0, 0]);
  });

  test("eine fehlende Nacht zählt nicht als Minus", () => {
    expect(summarize(run([...same(30), 420, null, 420, 420, 360, null, 420]), TODAY)!.balance).toMatchObject({ total: -60, nights: 5 });
  });

  test("beginnt erst mit 14 Vergleichsnächten vor den sieben", () => {
    expect(summarize(run([...same(13), ...same(7)]), TODAY)!.balance).toBeNull();
    expect(summarize(run([...same(14), ...same(7)]), TODAY)!.balance).toMatchObject({ total: 0 });
  });

  test.each([[-190, "3 Std. 10 Min. weniger"], [-60, "1 Std. weniger"], [45, "45 Min. mehr"], [14, "So viel wie sonst"], [-14, "So viel wie sonst"]])("%d Minuten heißen „%s“", (total, text) => {
    expect(balanceText(total)).toBe(text);
  });
});

describe("die Gleichmäßigkeit", () => {
  test("nennt den Bereich, in dem die mittlere Hälfte der letzten 30 Nächte liegt", () => {
    // 401 bis 430: Ein Viertel liegt darunter, ein Viertel darüber.
    const { spread } = summarize(run(Array.from({ length: 30 }, (_, index) => 401 + index)), TODAY)!;
    expect(spread).toMatchObject({ low: 408.25, high: 422.75 });
    expect(spread!.values).toHaveLength(30);
  });

  test("eine einzelne kurze Nacht verschiebt ihn kaum", () => {
    expect(summarize(run([...same(20), 90]), TODAY)!.spread).toMatchObject({ low: 420, high: 420 });
  });

  test("braucht 14 Nächte", () => {
    expect(summarize(run(same(13)), TODAY)!.spread).toBeNull();
    expect(summarize(run(same(14)), TODAY)!.spread).not.toBeNull();
  });
});

test.each([["2026-12-26", "Letzte Nacht"], ["2026-12-25", "Nacht auf gestern"], ["2026-12-21", "Nacht auf Montag"], ["2026-12-01", "Nacht auf den 1. Dezember"], ["2025-01-15", "Nacht auf den 15. Januar 2025"]])("%s heißt „%s“", (day, name) => {
  expect(nightName(day, TODAY)).toBe(name);
});

describe("der Vergleich in Worten", () => {
  test("mit dem eigenen Schnitt, kleine Abstände heißen „Wie sonst“", () => {
    const sleep = summarize(run([...same(14), 420]), TODAY)!;
    expect([434, 435, 360, 550].map((value) => compareText(value, sleep))).toEqual(["Wie sonst", "15 Min. mehr als sonst", "1 Std. weniger als sonst", "2 Std. 10 Min. mehr als sonst"]);
  });

  test("am Anfang mit der längsten Nacht", () => {
    const sleep = summarize(run([480, 400]), TODAY)!;
    expect([480, 400].map((value) => compareText(value, sleep))).toEqual(["Deine längste Nacht bisher", "1 Std. 20 Min. kürzer als deine längste"]);
    expect(compareText(300, summarize(run([300]), TODAY)!)).toBe("Deine erste Nacht");
  });
});

describe("die Punkte der Regelmäßigkeit", () => {
  test("jede Nacht ist genau ein Punkt in ihrer Viertelstunde", () => {
    const { start, step, counts } = binsOf([405, 419, 420, 450]);
    expect({ start, step, counts }).toEqual({ start: 405, step: 15, counts: [2, 1, 0, 1] });
  });

  test("liegen die Nächte weit auseinander, fasst ein Platz eine halbe Stunde", () => {
    const { step, counts } = binsOf([90, 420, 700]);
    expect(step).toBe(30);
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(3);
    expect(counts.length).toBeLessThanOrEqual(24);
  });
});
