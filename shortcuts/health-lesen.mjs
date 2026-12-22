// Baut den Kurzbefehl „Health lesen“ (Aufgabe 0.4) als unsignierte Datei.
// Er zeigt vier Werte von gestern an und sendet nichts.
// Aufruf: node shortcuts/health-lesen.mjs <Zieldatei>
// Das Dateiformat ist von Apple nicht dokumentiert. Es folgt öffentlichen Beispielen.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const actions = [];
const uuid = () => randomUUID().toUpperCase();

/** Fügt eine Aktion hinzu und gibt den Verweis auf ihr Ergebnis zurück. */
function add(name, params = {}, outputName = "Ergebnis") {
  const id = uuid();
  actions.push({
    WFWorkflowActionIdentifier: `is.workflow.actions.${name}`,
    WFWorkflowActionParameters: { UUID: id, ...params },
  });
  return { Type: "ActionOutput", OutputUUID: id, OutputName: outputName };
}

const variable = (name) => ({ Type: "Variable", VariableName: name });
const attach = (ref) => ({ Value: ref, WFSerializationType: "WFTextTokenAttachment" });

/** Text mit eingesetzten Ergebnissen. Jeder Verweis steht an einem Platzhalterzeichen. */
function text(...parts) {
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

const setVariable = (name, ref) => add("setvariable", { WFVariableName: name, WFInput: attach(ref) });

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

/** Eigenschaft eines Messwerts direkt im Text, ohne eigene Aktion. */
const property = (ref, name, dateFormat) => ({
  ...ref,
  Aggrandizements: [
    { Type: "WFPropertyVariableAggrandizement", PropertyName: name },
    ...(dateFormat ? [{ Type: "WFDateFormatVariableAggrandizement", WFDateFormatStyle: "Custom", WFDateFormat: dateFormat }] : []),
  ],
});

const formatDay = (ref) =>
  add("format.date", { WFDate: text(ref), WFDateFormatStyle: "Custom", WFDateFormat: "yyyy-MM-dd" }, "Formatted Date");

const match = (input, ...pattern) =>
  add("text.match", { text: text(input), WFMatchTextPattern: text(...pattern), WFMatchTextCaseSensitive: false }, "Matches");

const calculate = (left, operation, right) =>
  add("math", {
    WFInput: attach(left), WFMathOperation: operation,
    WFMathOperand: typeof right === "string" ? right : attach(right),
  }, "Calculation Result");

/** Tageswert: nach Tag gruppiert, erster Eintrag ist gestern. */
function dayValue(name, type, unit) {
  const samples = findSamples(type, betweenYesterdayAndToday, {
    WFHKSampleFilteringGroupBy: "Day", WFHKSampleFilteringUnit: unit,
  });
  const first = add("getitemfromlist", { WFItemSpecifier: "First Item", WFInput: attach(samples) }, "Item from List");
  setVariable(name, detail(first, "Value"));
}

export function build() {
  actions.length = 0;

  const now = add("date", { WFDateActionMode: "Current Date" }, "Date");
  setVariable("Heute", add("adjustdate", { WFAdjustOperation: "Get Start of Day", WFDate: text(now) }, "Adjusted Date"));
  setVariable("Gestern", shiftDate(variable("Heute"), "Subtract", "1", "days"));
  dayValue("Schritte", "Steps", "count");
  dayValue("Ruhepuls", "Resting Heart Rate", "count/min");
  dayValue("HRV", "Heart Rate Variability", "ms");

  // Zuerst die schnellen Werte zeigen. Hakt der Schlaf, sind sie trotzdem da.
  add("showresult", {
    Text: text(
      "Gestern (1 von 2)\n\nSchritte: ", variable("Schritte"),
      "\nRuhepuls: ", variable("Ruhepuls"),
      "\nHRV (ms): ", variable("HRV"),
    ),
  });

  // Schlaf zählt zum Tag des Aufwachens: Phasen, die zwischen vorgestern 18 Uhr und gestern 18 Uhr beginnen.
  const yesterday = formatDay(variable("Gestern"));
  const dayBefore = formatDay(shiftDate(variable("Gestern"), "Subtract", "1", "days"));

  // Bei Schlaf soll der Filter „liegt zwischen“ nichts finden. Deshalb drei Tage holen und selbst eingrenzen.
  // Schleifen sind auf dem iPhone langsam: Sie schreibt nur je Phase eine Zeile, gerechnet wird danach am Stück.
  const sleep = findSamples("Sleep", lastThreeDays);
  const loop = uuid();
  add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 0, WFInput: attach(sleep) });
  const item = variable("Repeat Item");
  add("gettext", {
    WFTextActionText: text(
      property(item, "Start Date", LINE.start), "|", property(item, "End Date", LINE.end), "|", property(item, "Value"),
    ),
  }, "Text");
  const lines = add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 2 }, "Repeat Results");

  const all = joinLines(lines);
  const night = joinLines(match(all, ...nightPattern(dayBefore, yesterday)));
  // Millisekunden seit Mitternacht. Phasen über Mitternacht bekommen einen Tag dazu.
  // Grenze: Eine Phase genau über der Zeitumstellung ist hier um eine Stunde falsch.
  const sum = (pattern) =>
    add("statistics", { WFStatisticsOperation: "Sum", Input: attach(match(night, pattern)) }, "Sum");
  const starts = sum(START_PATTERN);
  const ends = sum(END_PATTERN);
  const midnights = add("count", { WFCountType: "Items", Input: attach(match(night, MIDNIGHT_PATTERN)) }, "Count");
  const milliseconds = calculate(calculate(ends, "-", starts), "+", calculate(midnights, "×", "86400000"));
  const minutes = calculate(milliseconds, "÷", "60000");
  const rounded = add("round", { WFInput: attach(minutes), WFRoundMode: "Normal", WFRoundTo: "Ones Place" }, "Rounded Number");

  add("showresult", { Text: text("Gestern (2 von 2)\n\nSchlaf (Minuten): ", rounded) });

  return {
    WFWorkflowClientVersion: "2607.0.5",
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: "900",
    WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59511 },
    WFWorkflowTypes: [],
    WFQuickActionSurfaces: [],
    WFWorkflowImportQuestions: [],
    WFWorkflowInputContentItemClasses: [],
    WFWorkflowOutputContentItemClasses: [],
    WFWorkflowHasShortcutInputVariables: false,
    WFWorkflowHasOutputFallback: false,
    WFWorkflowActions: [...actions],
  };
}

const joinLines = (list) =>
  add("text.combine", { text: attach(list), WFTextSeparator: "New Lines" }, "Combined Text");

// Eine Zeile je Schlafphase: „2026-01-14 23|82800000|2026-01-15|3600000|Kern“ (A = Millisekunden des Tages).
export const LINE = { start: "yyyy-MM-dd HH|A", end: "yyyy-MM-dd|A" };
export const nightPattern = (dayBefore, yesterday) => [
  "(?m)^(?:", dayBefore, " (?:18|19|2[0-9])|", yesterday, " (?:0[0-9]|1[0-7]))[|](?!.*(?:awake|wach|bed|bett)).*$",
];
export const START_PATTERN = "(?<= [0-9]{2}[|])[0-9]+";
export const END_PATTERN = "(?<=-[0-9]{2}[|])[0-9]+";
export const MIDNIGHT_PATTERN = "(?m)^([0-9-]{10}) [0-9]{2}[|][0-9]+[|](?!\\1)";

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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = process.argv[2];
  if (!target) throw new Error("Zieldatei fehlt: node shortcuts/health-lesen.mjs <Zieldatei>");
  writeFileSync(target, toPlist(build()), "utf8");
}
