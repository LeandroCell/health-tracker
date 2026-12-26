import { describe, expect, test } from "vitest";
import { type Drop, MOST, inkOf, layers, outline, sizeOf, spotsOf, wavesOf } from "./tropfen";

const drop = (index: number, values: Partial<Drop> = {}): Drop => ({ id: `${index.toString(16).padStart(8, "0")}-1111-4111-8111-${(index * 7919).toString(16).padStart(12, "0")}`, mood: 4, energy: 3, stress: 1, ...values });
const area = (drops: Drop[], wide: number) => spotsOf(drops, wide).reduce((sum, { radius }) => sum + Math.PI * radius ** 2, 0) / (4 * wide);

describe("Tropfen", () => {
  test("Farbe zeigt die Stimmung, ohne Angabe bleibt sie grau", () => {
    expect(new Set([1, 2, 3, 4, 5, null].map((mood) => inkOf(mood)[1])).size).toBe(6);
  });

  test("mehr Energie macht größer, ohne Angabe gilt die Mitte", () => {
    const sizes = [1, 2, 3, 4, 5].map(sizeOf);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizeOf(null)).toBe(sizeOf(3));
  });

  test("mehr Stress macht den Rand unruhiger, ohne Stress ist er rund", () => {
    expect(wavesOf(null).height).toBe(0);
    expect(wavesOf(1).height).toBe(0);
    for (const stress of [2, 3, 4, 5]) {
      expect(wavesOf(stress).height).toBeGreaterThan(wavesOf(stress - 1).height);
      // Nur mit ganzen Wellen schließt sich der Rand.
      expect(Number.isInteger(wavesOf(stress).count)).toBe(true);
    }
    expect(outline(1)).toContain("A40 40");
    expect(outline(5)).toMatch(/^M[\d.-]+ [\d.-]+L.*Z$/);
  });
});

describe("Blatt", () => {
  test("ein Eintrag fällt immer an dieselbe Stelle, auch wenn neue dazukommen", () => {
    const five = [5, 4, 3, 2, 1].map((index) => drop(index));
    const before = spotsOf(five, 1.2).at(-1)!;
    const after = spotsOf([drop(6), ...five], 1.2).at(-1)!;
    expect([after.x, after.y, after.turn]).toEqual([before.x, before.y, before.turn]);
  });

  test("einer allein liegt in der Mitte, die ersten rücken Stück für Stück auseinander", () => {
    const far = (count: number) => { const { x, y } = spotsOf(Array.from({ length: count }, (_, index) => drop(index + 1)), 1.2)[0]!; return Math.hypot(x, y); };
    expect(far(1)).toBe(0);
    expect(far(2)).toBeGreaterThan(0);
    expect(far(5)).toBeGreaterThan(far(2));
  });

  test("viele Tropfen werden kleiner und füllen zusammen gleich viel, einer allein bleibt auf dem Blatt", () => {
    const many = Array.from({ length: 20 }, (_, index) => drop(index + 1));
    expect(area(many, 1.2)).toBeCloseTo(0.68, 2);
    expect(area(many.slice(0, 8), 1.2)).toBeCloseTo(0.68, 2);
    expect(spotsOf([drop(1, { energy: 5 })], 1.2)[0]!.radius).toBeLessThan(0.9);
    expect(spotsOf([], 1.2)).toEqual([]);
  });

  test("höchstens so viele, wie die Zeichnung kann, die neuesten zuerst", () => {
    const spots = spotsOf(Array.from({ length: 40 }, (_, index) => drop(index + 1)), 1.2);
    expect(spots).toHaveLength(MOST);
    expect(spots[0]!.id).toBe(drop(1).id);
  });
});

describe("Was auf dem Blatt liegt", () => {
  const [draft, saved, old] = [drop(3), drop(2), drop(1)];

  test("der angefangene Eintrag liegt oben, der gespeicherte bleibt auch dann, wenn er nicht auf dieser Seite steht", () => {
    expect(layers(draft, saved, [old])).toEqual([draft, saved, old]);
    expect(layers(null, undefined, [old])).toEqual([old]);
  });

  test("steht der gespeicherte schon in der Liste, liegt er nur einmal da", () => {
    expect(layers(null, saved, [saved, old])).toEqual([saved, old]);
    // Beim Ändern gilt, was gerade im Formular steht.
    expect(layers({ ...old, mood: 1 }, undefined, [saved, old])).toEqual([{ ...old, mood: 1 }, saved]);
  });
});
