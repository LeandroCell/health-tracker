import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { activeArea, areas, findModule, moduleHref, stageName } from "../../ui/bereiche";
import { contrast } from "../support/contrast";

const modules = areas.flatMap((area) => area.modules.map((module) => ({ area, module })));
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

describe("Bereiche und Module", () => {
  it("kennt die fünf Bereiche in fester Reihenfolge", () => {
    expect(areas.map(({ name, href }) => [name, href])).toEqual([
      ["Heute", "/"], ["Trends", "/trends"], ["Eintragen", "/eintragen"], ["Labor", "/labor"], ["Wir", "/wir"],
    ]);
  });

  it("gibt jedem Modul eine eigene Adresse", () => {
    const addresses = modules.map(({ area, module }) => moduleHref(area, module));
    expect(new Set(addresses).size).toBe(addresses.length);
    for (const address of addresses) expect(address).toMatch(/^\/[a-z-]+(\/[a-z-]+)?$/);
  });

  it.each([
    ["/", "/"],
    ["/trends", "/trends"],
    ["/trends/schlaf", "/trends"],
    ["/konto", undefined],
    ["/konto/loeschen", undefined],
    ["/trendsetter", undefined],
  ])("%s gehört zum Bereich %s", (path, href) => {
    expect(activeArea(path)?.href).toBe(href);
  });

  it("ordnet auch Module mit eigener Adresse ihrem Bereich zu", () => {
    const own = modules.find(({ module }) => module.href);
    if (own) expect(activeArea(own.module.href!)).toBe(own.area);
  });

  it("findet nur vorhandene Module", () => {
    expect(findModule("/trends", "schlaf")?.module.name).toBe("Schlaf");
    expect(findModule("/trends", "gibt-es-nicht")).toBeUndefined();
    expect(findModule("/trends", "tagebuch")).toBeUndefined();
  });

  it("nennt die Stufen so wie tasks/todo.md", () => {
    const todo = readFileSync("tasks/todo.md", "utf8");
    for (const { module } of modules) expect(todo).toContain(`## Stufe ${module.stage}: ${stageName(module.stage)}`);
  });

  it.each(modules.map(({ module }) => [module.name, module.color]))("Symbol von „%s“ hebt sich von %s ab", (_name, color) => {
    expect(contrast("rgb(255, 255, 255)", rgb(color))).toBeGreaterThanOrEqual(4.5);
  });
});
