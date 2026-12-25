import { expect, test } from "vitest";
import { NIGHT_PACKET, packetsOf, sizeOf } from "./paket";
import type { ImportNight, ImportValue } from "./rechnen";

const night = (index: number, count: number): ImportNight => ({
  day: String(index), segments: Array.from({ length: count }, () => ({ start: String(index), end: String(index), phase: "core" })),
});
const value: ImportValue = { day: "2026-01-15", metric: "steps", value: 1 };

test("erst die Tageswerte, dann die Nächte, und keine Nacht wird geteilt", () => {
  const nights = Array.from({ length: 300 }, (_, index) => night(index, 37));
  const packets = packetsOf({ values: Array(2_001).fill(value), nights });
  expect(packets.map(sizeOf)).toEqual([2_000, 1, 4_477, 4_477, 2_146]);
  const starts = packets.flatMap((packet) => ("segments" in packet ? [new Set(packet.segments.map(({ start }) => start))] : []));
  expect(starts.reduce((sum, { size }) => sum + size, 0)).toBe(300);
  expect(Math.max(...packets.map(sizeOf))).toBeLessThanOrEqual(NIGHT_PACKET);
});

test("ohne Nächte oder ohne Werte entsteht kein leeres Paket", () => {
  expect(packetsOf({ values: [value], nights: [] })).toEqual([{ values: [value] }]);
  expect(packetsOf({ values: [], nights: [] })).toEqual([]);
});
