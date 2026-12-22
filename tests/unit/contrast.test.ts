import { expect, test } from "vitest";
import { contrast } from "../support/contrast";

test("Schwarz auf Weiß hat den höchsten Kontrast", () => {
  expect(contrast("rgb(0, 0, 0)", "rgb(255, 255, 255)")).toBeCloseTo(21, 2);
});

test("Reihenfolge der Farben ist egal", () => {
  expect(contrast("rgb(255, 255, 255)", "rgb(118, 118, 118)")).toBeCloseTo(4.54, 2);
});

test("halb durchsichtiger Text wird mit dem Hintergrund gemischt", () => {
  expect(contrast("rgba(0, 0, 0, 0)", "rgb(255, 255, 255)")).toBeCloseTo(1, 2);
});

test("unbekannte Schreibweise wird gemeldet statt falsch berechnet", () => {
  expect(() => contrast("red", "rgb(255, 255, 255)")).toThrow("red");
});
