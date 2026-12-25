import { expect, test } from "vitest";
import { RINGS, placeOf, ringsOf } from "./ringe";

const TODAY = "2026-01-15"; // Donnerstag
const rings = (days: string[], goal = 3) => ringsOf({ goal, days }, TODAY);

test("zwölf Wochen zu sieben Tagen, innen die älteste, außen die laufende", () => {
  const all = rings([]);
  expect(all).toHaveLength(RINGS);
  expect(all.every(({ pieces }) => pieces.length === 7)).toBe(true);
  expect([all[0]!.pieces[0]!.day, all[11]!.pieces[0]!.day, all[11]!.pieces[6]!.day]).toEqual(["2025-10-27", "2026-01-12", "2026-01-18"]);
});

test("jedes Stück ist abgehakt, frei oder kommt noch", () => {
  expect(rings(["2026-01-13", "2026-01-17"])[11]!.pieces.map(({ state }) => state)).toEqual(["free", "done", "free", "free", "ahead", "ahead", "ahead"]);
});

test("mit erreichtem Ziel ist der Ring geschlossen", () => {
  const days = ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-12", "2026-01-13"];
  expect(rings(days).slice(-2).map(({ closed }) => closed)).toEqual([true, false]);
  expect(rings(days, 2).slice(-2).map(({ closed }) => closed)).toEqual([true, true]);
});

test("die laufende Woche leuchtet voll, ältere werden dunkler, geschaffte sind heller als andere", () => {
  const all = rings(["2025-10-27", "2025-10-28", "2025-10-29", "2026-01-05", "2026-01-06", "2026-01-07", "2025-12-29", "2026-01-12"]);
  const light = (index: number) => all[index]!.pieces[0]!.light;
  expect(light(11)).toBe(1);
  expect(light(10)).toBeGreaterThan(light(0));
  expect(light(10)).toBeGreaterThan(light(9));
  for (const { pieces } of all) for (const piece of pieces) expect(piece.light).toBeGreaterThan(0);
});

test("Tage, die älter sind als der innerste Ring, stören nicht", () => {
  expect(rings(["2025-10-26"])).toEqual(rings([]));
});

test("die Stücke liegen nebeneinander und die Ringe übereinander, ohne sich zu berühren", () => {
  expect(placeOf(0, 0).from).toBeGreaterThan(-Math.PI / 2);
  for (let ring = 0; ring < RINGS; ring++) {
    for (let piece = 0; piece < 7; piece++) {
      const { from, to, radius, width } = placeOf(ring, piece);
      expect(to).toBeGreaterThan(from);
      // Runde Enden ragen eine halbe Strichstärke über das Stück hinaus.
      if (piece < 6) expect((placeOf(ring, piece + 1).from - to) * radius).toBeGreaterThan(width);
      if (ring < RINGS - 1) expect(placeOf(ring + 1, piece).radius - placeOf(ring + 1, piece).width / 2).toBeGreaterThan(radius + width / 2);
    }
  }
});
