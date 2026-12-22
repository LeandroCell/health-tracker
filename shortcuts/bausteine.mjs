// Bausteine für die Kurzbefehle: Aktionen, Messwerte lesen, Datei schreiben.
// Das Dateiformat ist von Apple nicht dokumentiert. Es folgt öffentlichen Beispielen.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const actions = [];
export const uuid = () => randomUUID().toUpperCase();

/** Fügt eine Aktion hinzu und gibt den Verweis auf ihr Ergebnis zurück. */
export function add(name, params = {}, outputName = "Ergebnis") {
  const id = uuid();
  actions.push({
    WFWorkflowActionIdentifier: `is.workflow.actions.${name}`,
    WFWorkflowActionParameters: { UUID: id, ...params },
  });
  return { Type: "ActionOutput", OutputUUID: id, OutputName: outputName };
}

export const variable = (name) => ({ Type: "Variable", VariableName: name });
export const attach = (ref) => ({ Value: ref, WFSerializationType: "WFTextTokenAttachment" });

/** Text mit eingesetzten Ergebnissen. Jeder Verweis steht an einem Platzhalterzeichen. */
export function text(...parts) {
  let string = "";
  const attachmentsByRange = {};
  for (const part of parts) {
    if (typeof part === "string") {
      string += part;
    } else {
      attachmentsByRange[`{${string.length}, 1}`] = part;
      string += "\uFFFC";
    }
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: "WFTextTokenString" };
}

export const setVariable = (name, ref) => add("setvariable", { WFVariableName: name, WFInput: attach(ref) });

function shiftDate(from, operation, magnitude, unit) {
  return add("adjustdate", {
    WFAdjustOperation: operation,
    WFDate: text(from),
    WFDuration: { Value: { Unit: unit, Magnitude: magnitude }, WFSerializationType: "WFQuantityFieldValue" },
  }, "Adjusted Date");
}

const DAY = 16; // Kennzahl für „Tag“ in Datumsfiltern
const betweenYesterdayAndToday = {
  Bounded: true, Operator: 1003, Property: "Start Date", Removable: true,
  Values: { Date: attach(variable("Gestern")), AnotherDate: attach(variable("Heute")), Unit: DAY },
};
const lastThreeDays = {
  Bounded: true, Operator: 1001, Property: "Start Date", Removable: true,
  Values: { Number: "3", Unit: DAY },
};

function findSamples(type, dateFilter, extra = {}) {
  return add("filter.health.quantity", {
    WFContentItemFilter: {
      Value: {
        WFActionParameterFilterPrefix: 1,
        WFContentPredicateBoundedDate: false,
        WFActionParameterFilterTemplates: [
          {
            Bounded: true, Operator: 4, Property: "Type", Removable: false,
            Values: { Enumeration: { Value: type, WFSerializationType: "WFStringSubstitutableState" } },
          },
          dateFilter,
        ],
      },
      WFSerializationType: "WFContentPredicateTableTemplate",
    },
    WFContentItemSortProperty: "Start Date",
    WFContentItemSortOrder: "Oldest First",
    WFContentItemLimitEnabled: false,
    WFHKSampleFilteringFillMissing: false,
    ...extra,
  }, "Health Samples");
}

const detail = (sample, property) =>
  add("properties.health.quantity", { WFContentItemPropertyName: property, WFInput: attach(sample) }, property);

const secondsBetween = (from, to) =>
  add("gettimebetweendates", {
    WFTimeUntilUnit: "Seconds", WFTimeUntilFromDate: text(from), WFInput: text(to),
  }, "Time Between Dates");

/**
 * Tageswert: nach Tag gruppiert, erster Eintrag ist gestern.
 * Ohne Messung bricht iOS den Kurzbefehl ab. Mit `fillMissing` kommt stattdessen eine 0.
 */
export function dayValue(name, type, unit, fillMissing = false) {
  const samples = findSamples(type, betweenYesterdayAndToday, {
    WFHKSampleFilteringGroupBy: "Day", WFHKSampleFilteringUnit: unit, WFHKSampleFilteringFillMissing: fillMissing,
  });
  const first = add("getitemfromlist", { WFItemSpecifier: "First Item", WFInput: attach(samples) }, "Item from List");
  setVariable(name, detail(first, "Value"));
}

/** Führt die Aktionen in `inner` nur aus, wenn das Muster im Text vorkommt (100) oder fehlt (101). */
export const HAS_MATCH = 100;
export const NO_MATCH = 101;
export function when(condition, input, pattern, inner) {
  const matches = add("text.match", {
    text: input, WFMatchTextPattern: pattern, WFMatchTextCaseSensitive: false,
  }, "Matches");
  const group = uuid();
  add("conditional", {
    GroupingIdentifier: group, WFControlFlowMode: 0, WFCondition: condition,
    WFInput: { Type: "Variable", Variable: attach(matches) },
  });
  inner();
  add("conditional", { GroupingIdentifier: group, WFControlFlowMode: 2 });
}

export const append = (name, ref) => add("appendvariable", { WFVariableName: name, WFInput: attach(ref) });
const statistic = (operation, name) =>
  add("statistics", { WFStatisticsOperation: operation, Input: attach(variable(name)) }, operation);

/**
 * „Gruppieren nach Tag“ zählt Schritte von iPhone und Watch doppelt (auf dem iPhone geprüft).
 * Deshalb beide getrennt summieren und die höhere Summe nehmen. Trägt man die Uhr nur einen Teil
 * des Tages, fehlen die Schritte des anderen Geräts.
 */
export function steps() {
  const samples = findSamples("Steps", betweenYesterdayAndToday, { WFHKSampleFilteringUnit: "count" });
  const loop = uuid();
  add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 0, WFInput: attach(samples) });
  const item = variable("Repeat Item");
  const value = detail(item, "Value");
  const line = text(secondsBetween(detail(item, "Start Date"), variable("Heute")), " | ", detail(item, "Source"));
  when(HAS_MATCH, line, WATCH_PATTERN, () => append("SchritteWatch", value));
  when(HAS_MATCH, line, OTHER_PATTERN, () => append("SchritteAndere", value));
  add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 2 });
  append("Schrittsummen", statistic("Sum", "SchritteWatch"));
  append("Schrittsummen", statistic("Sum", "SchritteAndere"));
  setVariable("Schritte", statistic("Maximum", "Schrittsummen"));
}

// Zeile „Sekunden bis heute | Quelle“. Null oder negativ heißt: Schritte von heute, zählen nicht.
export const WATCH_PATTERN = "^[1-9][^|]*[|].*watch";
export const OTHER_PATTERN = "^[1-9][^|]*[|](?!.*watch)";
export const SKIP_PATTERN = "[-−][0-9]|awake|wach|bed|bett";

const escapeXml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function toXml(value) {
  if (typeof value === "string") return `<string>${escapeXml(value)}</string>`;
  if (typeof value === "boolean") return value ? "<true/>" : "<false/>";
  if (Number.isInteger(value)) return `<integer>${value}</integer>`;
  if (Array.isArray(value)) return `<array>${value.map(toXml).join("\n")}</array>`;
  if (value && typeof value === "object") {
    return `<dict>${Object.entries(value).map(([k, v]) => `<key>${escapeXml(k)}</key>${toXml(v)}`).join("\n")}</dict>`;
  }
  throw new TypeError(`Nicht darstellbar: ${value}`);
}

export const toPlist = (root) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">${toXml(root)}</plist>\n`;

/** Legt `Heute`, `Gestern` und das Zeitfenster für den Schlaf an. */
export function dates() {
  const now = add("date", { WFDateActionMode: "Current Date" }, "Date");
  setVariable("Heute", add("adjustdate", { WFAdjustOperation: "Get Start of Day", WFDate: text(now) }, "Adjusted Date"));
  setVariable("Gestern", shiftDate(variable("Heute"), "Subtract", "1", "days"));
  // Schlaf zählt zum Tag des Aufwachens: vorgestern 18 Uhr bis gestern 18 Uhr.
  setVariable("SchlafVon", shiftDate(variable("Gestern"), "Subtract", "6", "hr"));
  setVariable("SchlafBis", shiftDate(variable("Heute"), "Subtract", "6", "hr"));
}

/** Schlaf in Minuten, gerundet. */
export function sleepMinutes() {
  // Bei Schlaf soll der Filter „liegt zwischen“ nichts finden. Deshalb drei Tage holen und selbst eingrenzen.
  const sleep = findSamples("Sleep", lastThreeDays);
  const loop = uuid();
  add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 0, WFInput: attach(sleep) });
  const item = variable("Repeat Item");
  const phase = detail(item, "Value");
  const start = detail(item, "Start Date");
  const end = detail(item, "End Date");
  const afterStart = secondsBetween(variable("SchlafVon"), start);
  const beforeEnd = secondsBetween(start, variable("SchlafBis"));
  // Negativer Abstand heißt: außerhalb des Zeitfensters. Wach und Im Bett zählen nicht.
  when(NO_MATCH, text(afterStart, " | ", beforeEnd, " | ", phase), SKIP_PATTERN, () =>
    append("Schlafsekunden", secondsBetween(start, end)));
  add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 2 });

  const sum = statistic("Sum", "Schlafsekunden");
  const minutes = add("math", { WFInput: attach(sum), WFMathOperation: "÷", WFMathOperand: "60" }, "Calculation Result");
  return add("round", { WFInput: attach(minutes), WFRoundMode: "Normal", WFRoundTo: "Ones Place" }, "Rounded Number");
}

/** Baut den ganzen Kurzbefehl aus den Aktionen, die `fill` hinzufügt. */
export function workflow(fill, importQuestions = []) {
  actions.length = 0;
  fill();
  return {
    WFWorkflowClientVersion: "2607.0.5",
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: "900",
    WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59511 },
    WFWorkflowTypes: [],
    WFQuickActionSurfaces: [],
    WFWorkflowImportQuestions: importQuestions,
    WFWorkflowInputContentItemClasses: [],
    WFWorkflowOutputContentItemClasses: [],
    WFWorkflowHasShortcutInputVariables: false,
    WFWorkflowHasOutputFallback: false,
    WFWorkflowActions: [...actions],
  };
}

/** Schreibt die Datei, wenn das Skript direkt gestartet wird. */
export function writeIfMain(url, build) {
  if (!process.argv[1] || url !== pathToFileURL(process.argv[1]).href) return;
  const target = process.argv[2];
  if (!target) throw new Error("Zieldatei fehlt: node <Skript> <Zieldatei>");
  writeFileSync(target, toPlist(build()), "utf8");
}
