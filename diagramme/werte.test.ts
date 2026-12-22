import { describe, expect, test } from "vitest";
import { axisOf, dayPoints, formatValue, hourPoints, summaryOf, valuesIn } from "./werte";

const berlin = "Europe/Berlin";
const steps = { unit: "Schritte" };
const pulse = { unit: "Schläge/min" };
const weight = { unit: "kg", digits: 1 };

describe("Schreibweise", () => {
  test("Zahlen mit Tausenderpunkt und festen Nachkommastellen", () => {
    expect(formatValue(8240, steps)).toBe("8.240 Schritte");
    expect(formatValue(80, weight)).toBe("80,0 kg");
  });

  test.each([[432, "7 Std. 12 Min."], [45, "45 Min."], [60, "1 Std. 0 Min."], [59.6, "1 Std. 0 Min."], [119.7, "2 Std. 0 Min."]])("%d Minuten: %s", (minutes, text) => {
    expect(formatValue(minutes, "duration")).toBe(text);
  });
});

describe("Tageswerte", () => {
  test("Fehlende Tage bleiben leer und werden nicht 0", () => {
    const points = dayPoints({ view: "woche", day: "2026-12-22" }, [{ day: "2026-12-21", value: 8240 }, { day: "2026-12-23", value: 4000 }], steps);
    expect(points.map(({ value }) => value)).toEqual([8240, null, 4000, null, null, null, null]);
    expect(points[0]!.text).toBe("8.240 Schritte");
    expect(points[1]!.text).toBe("Kein Wert");
  });

  test("Werte außerhalb des Zeitraums zählen nicht", () => {
    const points = dayPoints({ view: "woche", day: "2026-12-22" }, [{ day: "2026-12-20", value: 1 }, { day: "2026-12-28", value: 2 }], steps);
    expect(points.every(({ value }) => value === null)).toBe(true);
  });

  test("Das Jahr zeigt den Schnitt der vorhandenen Tage und nennt ihre Zahl", () => {
    const points = dayPoints({ view: "jahr", day: "2026-12-22" }, [
      { day: "2026-01-01", value: 1000 }, { day: "2026-01-31", value: 2000 }, { day: "2026-03-05", value: 500 }, { day: "2025-01-05", value: 90000 },
    ], steps);
    expect(points[0]).toMatchObject({ value: 1500, text: "1.500 Schritte", detail: "Schnitt aus 2 Tagen" });
    expect(points[1]).toMatchObject({ value: null, text: "Kein Wert" });
    expect(points[1]!.detail).toBeUndefined();
    expect(points[2]!.detail).toBe("Schnitt aus 1 Tag");
  });

  test("Zwei Werte für denselben Tag sind ein Fehler, kein stiller Schnitt", () => {
    const twice = [{ day: "2026-12-21", value: 80 }, { day: "2026-12-21", value: 82 }];
    for (const view of ["woche", "monat", "jahr"] as const) expect(() => dayPoints({ view, day: "2026-12-22" }, twice, weight)).toThrow("Zwei Werte für 2026-12-21");
    expect(() => valuesIn({ view: "tag", day: "2026-12-21" }, twice)).toThrow("Zwei Werte für 2026-12-21");
  });
});

describe("Stundenwerte", () => {
  test("landen in ihrer Stunde und zeigen die Spanne", () => {
    const points = hourPoints("2026-01-15", berlin, [{ start: "2026-01-15T05:00:00Z", value: 58.4, min: 51, max: 77 }], pulse);
    expect(points).toHaveLength(24);
    expect(points[6]).toMatchObject({ label: "6–7 Uhr", value: 58.4, low: 51, high: 77, text: "58 Schläge/min", detail: "51 bis 77" });
    expect(points.filter(({ value }) => value !== null)).toHaveLength(1);
  });

  test("andere Schreibweisen desselben Zeitpunkts gelten auch", () => {
    // So schreibt Supabase Zeitpunkte.
    expect(hourPoints("2026-01-15", berlin, [{ start: "2026-01-15T05:00:00+00:00", value: 58, min: 51, max: 77 }], pulse)[6]!.value).toBe(58);
  });

  test("die doppelte Stunde im Herbst behält beide Werte", () => {
    const points = hourPoints("2026-10-25", berlin, [
      { start: "2026-10-25T00:00:00Z", value: 50, min: 48, max: 55 },
      { start: "2026-10-25T01:00:00Z", value: 60, min: 57, max: 66 },
    ], pulse);
    expect(points.slice(2, 4).map(({ label, value }) => [label, value])).toEqual([["2–3 Uhr (MESZ)", 50], ["2–3 Uhr (MEZ)", 60]]);
  });

  test("Stunden des Nachbartags zählen nicht, zwei Werte für eine Stunde sind ein Fehler", () => {
    const at = (start: string) => ({ start, value: 60, min: 50, max: 70 });
    expect(hourPoints("2026-01-15", berlin, [at("2026-01-14T22:00:00Z"), at("2026-01-15T23:00:00Z")], pulse).every(({ value }) => value === null)).toBe(true);
    expect(() => hourPoints("2026-01-15", berlin, [at("2026-01-15T05:00:00Z"), at("2026-01-15T05:00:00Z")], pulse)).toThrow("Zwei Werte");
  });
});

test("Der Schnitt über das Jahr rechnet mit Tagen, nicht mit Monatsschnitten", () => {
  const days = [{ day: "2026-01-01", value: 1000 }, { day: "2026-01-02", value: 1000 }, { day: "2026-02-01", value: 4000 }, { day: "2025-12-31", value: 90000 }];
  const values = valuesIn({ view: "jahr", day: "2026-12-22" }, days);
  expect(values).toEqual([1000, 1000, 4000]);
  expect(summaryOf(values, steps, "Tag", "Tagen")).toEqual({ text: "2.000 Schritte", label: "Schnitt aus 3 Tagen" });
});

describe("Senkrechte Achse", () => {
  const ticks = (values: number[], fromZero: boolean, format: Parameters<typeof axisOf>[2]) => axisOf(values, fromZero, format).map(({ value }) => value);

  test("Säulen beginnen bei 0 und enden über dem größten Wert", () => {
    expect(ticks([8240, 12480], true, steps)).toEqual([0, 5000, 10000, 15000]);
    expect(axisOf([8240, 12480], true, steps).map(({ label }) => label)).toEqual(["0", "5.000", "10.000", "15.000"]);
    expect(ticks([3], true, steps)).toEqual([0, 1, 2, 3]);
  });

  test("Dauer bekommt ganze Stunden", () => {
    expect(axisOf([432, 390], true, "duration").map(({ label }) => label)).toEqual(["0 Std.", "2 Std.", "4 Std.", "6 Std.", "8 Std."]);
    expect(axisOf([20], true, "duration").map(({ label }) => label)).toEqual(["0 Std.", "1 Std."]);
  });

  test("Linien umschließen die Werte, ohne winzige Unterschiede aufzublasen", () => {
    expect(ticks([52, 68], false, pulse)).toEqual([50, 55, 60, 65, 70]);
    const [first, last] = [ticks([80, 80.1], false, weight)[0]!, ticks([80, 80.1], false, weight).at(-1)!];
    expect(last - first).toBeGreaterThanOrEqual(4);
    expect(first).toBeLessThanOrEqual(80);
  });

  test("echte Nullen und ein einzelner negativer Wert haben auch eine Achse", () => {
    for (const fromZero of [true, false]) expect(ticks([0, 0], fromZero, steps)).toEqual([0, 1]);
    const axis = ticks([-1], false, weight);
    expect(axis.length).toBeGreaterThanOrEqual(2);
    expect(axis[0]).toBeLessThanOrEqual(-1);
    expect(axis.at(-1)).toBeGreaterThanOrEqual(-1);
  });

  test.each([[[80]], [[80, 80, 80]], [[1]], [[0.1]], [[99999.5, 100000]]])("bleibt sinnvoll bei %j", (values) => {
    for (const fromZero of [true, false]) {
      const axis = axisOf(values, fromZero, weight);
      expect(axis.length).toBeGreaterThanOrEqual(2);
      expect(axis.length).toBeLessThanOrEqual(7);
      expect(axis[0]!.value).toBeGreaterThanOrEqual(0);
      expect(axis[0]!.value).toBeLessThanOrEqual(Math.min(...values));
      expect(axis.at(-1)!.value).toBeGreaterThanOrEqual(Math.max(...values));
      expect(new Set(axis.map(({ label }) => label)).size).toBe(axis.length);
    }
  });
});
