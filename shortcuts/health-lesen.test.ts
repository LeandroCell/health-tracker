import { describe, expect, it } from "vitest";
import { OTHER_PATTERN, SKIP_PATTERN, toPlist, WATCH_PATTERN } from "./bausteine.mjs";
import { build } from "./health-lesen.mjs";

type Action = { WFWorkflowActionIdentifier: string; WFWorkflowActionParameters: Record<string, unknown> };
const actions = build().WFWorkflowActions as Action[];
const names = actions.map((a) => a.WFWorkflowActionIdentifier.replace("is.workflow.actions.", ""));

describe("Kurzbefehl „Health lesen“", () => {
  it("nutzt nur Aktionen, die lesen, rechnen und anzeigen", () => {
    expect([...new Set(names)].sort()).toEqual([
      "adjustdate", "appendvariable", "conditional", "date", "filter.health.quantity", "getitemfromlist",
      "gettext", "gettimebetweendates", "math", "number", "properties.health.quantity", "repeat.each", "round",
      "setvariable", "showresult", "statistics", "text.combine", "text.match",
    ]);
    expect(toPlist(build())).not.toMatch(/https?:\/\/(?!www\.apple\.com\/DTDs)/);
  });

  it("verweist nur auf Ergebnisse und Variablen, die es vorher schon gibt", () => {
    const known = new Set<unknown>(["Repeat Item"]);
    for (const { WFWorkflowActionParameters: params } of actions) {
      JSON.stringify(params, (key, value) => {
        if (key === "OutputUUID" || key === "VariableName") expect(known).toContain(value);
        return value;
      });
      known.add(params.UUID);
      if (params.WFVariableName) known.add(params.WFVariableName);
    }
  });

  it("schließt Schleife und Bedingung in der richtigen Reihenfolge", () => {
    const open: unknown[] = [];
    for (const { WFWorkflowActionParameters: p } of actions) {
      if (p.WFControlFlowMode === 0) open.push(p.GroupingIdentifier);
      if (p.WFControlFlowMode === 2) expect(open.pop()).toBe(p.GroupingIdentifier);
    }
    expect(open).toEqual([]);
  });

  it("setzt jeden Verweis genau auf ein Platzhalterzeichen", () => {
    JSON.stringify(actions, (_key, value) => {
      if (value?.attachmentsByRange) {
        for (const range of Object.keys(value.attachmentsByRange)) {
          expect(value.string[Number(range.match(/\d+/)![0])]).toBe("\uFFFC");
        }
        expect(value.string.split("\uFFFC").length - 1).toBe(Object.keys(value.attachmentsByRange).length);
      }
      return value;
    });
  });

  it.each([
    ["3600 | Apple Watch von Test", true, false],
    ["3600 | iPhone von Test", false, true],
    ["0 | iPhone", false, false],
    ["-60 | Apple Watch", false, false],
    ["−60 | iPhone", false, false],
  ])("Schritte „%s“: Watch %s, andere %s", (line, watch, other) => {
    expect(new RegExp(WATCH_PATTERN, "i").test(line)).toBe(watch);
    expect(new RegExp(OTHER_PATTERN, "i").test(line)).toBe(other);
  });

  it("gruppiert Schritte nicht nach Tag, weil das doppelt zählt", () => {
    const steps = actions.filter((a) => JSON.stringify(a).includes('"Value":"Steps"'));
    expect(steps).toHaveLength(1);
    expect(steps[0]?.WFWorkflowActionParameters).not.toHaveProperty("WFHKSampleFilteringGroupBy");
  });

  it.each([
    ["3600 | 7200 | Kern", false],
    ["3600 | 7200 | REM-Phase", false],
    ["0 | 86400 | Tief", false],
    ["3600 | 7200 | Wach", true],
    ["3600 | 7200 | Awake", true],
    ["3600 | 7200 | Im Bett", true],
    ["-60 | 90000 | Kern", true],
    ["90000 | −60 | Kern", true],
  ])("Schlafphase „%s“ übersprungen: %s", (line, skipped) => {
    expect(new RegExp(SKIP_PATTERN, "i").test(line)).toBe(skipped);
  });
});
