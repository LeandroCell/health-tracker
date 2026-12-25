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

export function shiftDate(from, operation, magnitude, unit) {
  return add("adjustdate", {
    WFAdjustOperation: operation,
    WFDate: text(from),
    WFDuration: { Value: { Unit: unit, Magnitude: magnitude }, WFSerializationType: "WFQuantityFieldValue" },
  }, "Adjusted Date");
}

const DAY = 16; // Kennzahl für „Tag“ in Datumsfiltern
export const betweenYesterdayAndToday = {
  Bounded: true, Operator: 1003, Property: "Start Date", Removable: true,
  Values: { Date: attach(variable("Gestern")), AnotherDate: attach(variable("Heute")), Unit: DAY },
};
export const lastDays = (number) => ({
  Bounded: true, Operator: 1001, Property: "Start Date", Removable: true,
  Values: { Number: String(number), Unit: DAY },
});

export function findSamples(type, dateFilter, extra = {}) {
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

export const detail = (sample, property) =>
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

/** Führt `inner` nur aus, wenn es zu `ref` einen Wert gibt (HAS_MATCH) oder keinen (NO_MATCH). */
export function ifValue(condition, ref, inner) {
  const group = uuid();
  add("conditional", {
    GroupingIdentifier: group, WFControlFlowMode: 0, WFCondition: condition,
    WFInput: { Type: "Variable", Variable: attach(ref) },
  });
  inner();
  add("conditional", { GroupingIdentifier: group, WFControlFlowMode: 2 });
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

const escapePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Muster für genau einen dieser Texte. */
export const exactly = (...values) => `^(${values.map(escapePattern).join("|")})$`;

/**
 * Führt `inner` nur aus, wenn die Variable genau diesen Text enthält.
 * Nicht über „Wenn … ist“: Mit diesem Vergleich und der Aktion „Nichts“ brach die erste Fassung 5 auf dem iPhone ab
 * („Wähle einen Wert für jeden Parameter“). Ohne beide läuft sie. Welche von beiden schuld war, ist offen.
 */
export const ifText = (name, value, inner) => when(HAS_MATCH, text(variable(name)), exactly(value), inner);

/** Leert eine Variable. Eine Suche ohne Treffer liefert nichts. */
export const clearVariable = (name) => setVariable(name, matchText("-", "^x$"));
export const joinLines = (ref) => add("text.combine", { text: attach(ref), WFTextSeparator: "New Lines" }, "Combined Text");

export const append = (name, ref) => add("appendvariable", { WFVariableName: name, WFInput: attach(ref) });
const statistic = (operation, name) =>
  add("statistics", { WFStatisticsOperation: operation, Input: attach(variable(name)) }, operation);

const matchText = (input, pattern) =>
  add("text.match", { text: input, WFMatchTextPattern: pattern, WFMatchTextCaseSensitive: false }, "Matches");
const difference = (left, right) =>
  add("math", { WFInput: attach(left), WFMathOperation: "-", WFMathOperand: attach(right) }, "Calculation Result");
const number = (value) => add("number", { WFNumberActionNumber: value }, "Number");
export const line = (...parts) => add("gettext", { WFTextActionText: text(...parts) }, "Text");

/** Führt die Aktionen in `inner` für jeden Eintrag aus. Innerhalb einer anderen Schleife braucht iOS `depth` 2. */
export function forEach(list, inner, depth = 1) {
  const loop = uuid();
  add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 0, WFInput: attach(list) });
  inner(variable(depth === 1 ? "Repeat Item" : `Repeat Item ${depth}`));
  add("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 2 });
}

/**
 * „Gruppieren nach Tag“ zählt Schritte von iPhone und Watch doppelt (auf dem iPhone geprüft).
 * Deshalb zählen alle Schritte der Uhr. Die vom iPhone kommen nur dazu, wenn die Uhr mindestens
 * 60 Sekunden davor und danach nichts gemessen hat. So kommt fast genau der Wert aus Health heraus.
 *
 * Die Messungen sind nach Beginn sortiert, ein Durchlauf reicht: Der Abstand zur Uhr davor steht sofort
 * fest. Für den Abstand danach merkt sich jede iPhone-Messung die Nummer der nächsten Uhr-Messung.
 */
export function steps() {
  const samples = findSamples("Steps", betweenYesterdayAndToday, { WFHKSampleFilteringUnit: "count" });
  const one = number("1");
  append("UhrNummer", one);
  append("UhrEnde", number("0"));
  const nextNumber = () => statistic("Sum", "UhrNummer");

  forEach(samples, (item) => {
    const value = detail(item, "Value");
    const startDate = detail(item, "Start Date");
    // Ab 18 Uhr am Vorabend gezählt, also immer größer als 0.
    const start = secondsBetween(variable("SchlafVon"), startDate);
    const end = secondsBetween(variable("SchlafVon"), detail(item, "End Date"));
    const source = text(secondsBetween(startDate, variable("Heute")), " | ", detail(item, "Source"));
    when(HAS_MATCH, source, WATCH_PATTERN, () => {
      append("GezaehlteSchritte", value);
      append("UhrBeginn", line("#", nextNumber(), ";", start));
      append("UhrEnde", end);
      append("UhrNummer", one);
    });
    when(HAS_MATCH, source, OTHER_PATTERN, () => {
      const gap = difference(start, statistic("Maximum", "UhrEnde"));
      when(HAS_MATCH, text(gap), GAP_PATTERN, () =>
        append("NurIphone", line(nextNumber(), ";", end, ";", value)));
    });
  });

  // Nach der letzten Uhr-Messung kommt keine mehr.
  append("UhrBeginn", line("#", nextNumber(), ";999999"));
  const starts = add("text.combine", { text: attach(variable("UhrBeginn")), WFTextSeparator: "New Lines" }, "Combined Text");
  ifValue(HAS_MATCH, variable("NurIphone"), () => forEach(variable("NurIphone"), (item) => {
    const next = matchText(text(starts), text("(?<=#", matchText(text(item), "^[0-9]+"), ";)[0-9]+"));
    const gap = difference(next, matchText(text(item), "(?<=;)[0-9]+(?=;)"));
    when(HAS_MATCH, text(gap), GAP_PATTERN, () =>
      append("GezaehlteSchritte", matchText(text(item), "[^;]+$")));
  }));
  setVariable("Schritte", statistic("Sum", "GezaehlteSchritte"));
}

// Mindestens 60 Sekunden.
const GAP_PATTERN = "^([6-9][0-9]|[0-9]{3,})([.,][0-9]+)?$";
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
  sleepWindow();
}

/** Zeitfenster für den Schlaf des Tages, der bei `Gestern` beginnt und bei `Heute` endet. */
export function sleepWindow() {
  // Schlaf zählt zum Tag des Aufwachens: 18 Uhr am Vorabend bis 18 Uhr.
  setVariable("SchlafVon", shiftDate(variable("Gestern"), "Subtract", "6", "hr"));
  setVariable("SchlafBis", shiftDate(variable("Heute"), "Subtract", "6", "hr"));
}

/** Bei Schlaf soll der Filter „liegt zwischen“ nichts finden. Deshalb ganze Tage holen und selbst eingrenzen. */
export const findSleep = (days) => findSamples("Sleep", lastDays(days));

/** Schlaf im Zeitfenster in Minuten, gerundet. */
export function sleepMinutes(sleep = findSleep(3)) {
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
