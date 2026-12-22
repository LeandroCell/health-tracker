import { describe, expect, it } from "vitest";
import { build, END_PATTERN, MIDNIGHT_PATTERN, nightPattern, START_PATTERN, toPlist } from "./health-lesen.mjs";

type Action = { WFWorkflowActionIdentifier: string; WFWorkflowActionParameters: Record<string, unknown> };
const actions = build().WFWorkflowActions as Action[];
const names = actions.map((a) => a.WFWorkflowActionIdentifier.replace("is.workflow.actions.", ""));

describe("Kurzbefehl „Health lesen“", () => {
  it("nutzt nur Aktionen, die lesen, rechnen und anzeigen", () => {
    expect([...new Set(names)].sort()).toEqual([
      "adjustdate", "count", "date", "filter.health.quantity", "format.date", "getitemfromlist", "gettext", "math",
      "properties.health.quantity", "repeat.each", "round", "setvariable", "showresult", "statistics", "text.combine",
      "text.match",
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

  it("führt in der langsamen Schleife nur eine Aktion aus", () => {
    const open: unknown[] = [];
    for (const { WFWorkflowActionParameters: p } of actions) {
      if (p.WFControlFlowMode === 0) open.push(p.GroupingIdentifier);
      if (p.WFControlFlowMode === 2) expect(open.pop()).toBe(p.GroupingIdentifier);
    }
    expect(open).toEqual([]);
    expect(names.lastIndexOf("repeat.each") - names.indexOf("repeat.each")).toBe(2);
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

  // Rechnet wie der Kurzbefehl, aber mit JavaScript statt auf dem iPhone.
  function minutes(lines: string[]) {
    const find = (input: string, pattern: string) =>
      input.match(new RegExp(pattern.replace("(?m)", ""), "gim")) ?? [];
    const night = find(lines.join("\n"), nightPattern("2026-01-14", "2026-01-15").join("")).join("\n");
    const sum = (pattern: string) => find(night, pattern).reduce((total, n) => total + Number(n), 0);
    return (sum(END_PATTERN) - sum(START_PATTERN) + find(night, MIDNIGHT_PATTERN).length * 86_400_000) / 60_000;
  }
  const H = 3_600_000;

  it("zählt Schlafphasen, auch über Mitternacht, ohne Wach und Im Bett", () => {
    expect(minutes([
      `2026-01-14 22|${22 * H}|2026-01-15|${7 * H}|Im Bett`,
      `2026-01-14 23|${23 * H}|2026-01-15|${1 * H}|Kern`,
      `2026-01-15 01|${1 * H}|2026-01-15|${2 * H}|Wach`,
      `2026-01-15 02|${2 * H}|2026-01-15|${2.5 * H}|REM-Phase`,
      `2026-01-15 02|${2.5 * H}|2026-01-15|${3 * H}|Awake`,
      `2026-01-15 03|${3 * H}|2026-01-15|${6 * H}|Tief`,
    ])).toBe(120 + 30 + 180);
  });

  it("lässt andere Nächte weg und kommt mit fehlenden Daten zurecht", () => {
    expect(minutes([
      `2026-01-14 17|${17 * H}|2026-01-14|${18 * H}|Kern`,
      `2026-01-14 18|${18 * H}|2026-01-14|${19 * H}|Kern`,
      `2026-01-15 17|${17 * H}|2026-01-15|${17.5 * H}|Kern`,
      `2026-01-15 18|${18 * H}|2026-01-15|${19 * H}|Kern`,
      `2026-01-16 02|${2 * H}|2026-01-16|${3 * H}|Kern`,
    ])).toBe(90);
    expect(minutes([])).toBe(0);
  });
});
