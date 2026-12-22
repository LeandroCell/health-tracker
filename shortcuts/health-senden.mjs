// Baut den Kurzbefehl „Health senden“ (Aufgabe 0.6) als unsignierte Datei.
// Er schickt die vier Werte von gestern an den Empfang und meldet sich nur bei Problemen.
// Der Schlüssel steht nicht in der Datei. Das iPhone fragt beim Hinzufügen danach.
// Aufruf: node shortcuts/health-senden.mjs <Zieldatei>
import {
  add, append, attach, dates, dayValue, HAS_MATCH, NO_MATCH, setVariable, sleepMinutes, steps, text, uuid,
  variable, when, workflow, writeIfMain,
} from "./bausteine.mjs";

export const ADDRESS = "https://health-tracker-mein-name.vercel.app/api/ingest";
// 0 heißt „keine Messung“ und wird nicht gesendet.
export const NUMBER_PATTERN = "^(?=.*[1-9])[0-9]+([.,][0-9]+)?$";

/** Führt `inner` nur aus, wenn es zu `ref` einen Wert gibt (HAS_MATCH) oder keinen (NO_MATCH). */
function ifValue(condition, ref, inner) {
  const group = uuid();
  add("conditional", {
    GroupingIdentifier: group, WFControlFlowMode: 0, WFCondition: condition,
    WFInput: { Type: "Variable", Variable: attach(ref) },
  });
  inner();
  add("conditional", { GroupingIdentifier: group, WFControlFlowMode: 2 });
}

const formatDate = (ref, pattern) =>
  add("format.date", { WFDate: text(ref), WFDateFormatStyle: "Custom", WFDateFormat: pattern }, "Formatted Date");
const valueOf = (key, ref) =>
  add("getvalueforkey", { WFDictionaryKey: key, WFGetDictionaryValueType: "Value", WFInput: attach(ref) }, "Dictionary Value");
const notify = (...message) =>
  add("notification", { WFNotificationActionTitle: "Health senden", WFNotificationActionBody: text(...message) });
const headers = (items) => ({
  Value: {
    WFDictionaryFieldValueItems: items.map(([key, value]) => ({ WFItemType: 0, WFKey: text(key), WFValue: value })),
  },
  WFSerializationType: "WFDictionaryFieldValue",
});

/** Hängt einen Wert an das Paket an. Fehlt er, fehlt er auch im Paket. */
function addToPacket(packet, metric, value) {
  when(HAS_MATCH, text(value), NUMBER_PATTERN, () => {
    const number = add("text.replace", {
      WFInput: text(value), WFReplaceTextFind: ",", WFReplaceTextReplace: ".",
    }, "Updated Text");
    append(packet, add("gettext", {
      WFTextActionText: text('{"day":"', variable("Tag"), `","metric":"${metric}","value":`, number, "}"),
    }, "Text"));
  });
}

function send(packet) {
  ifValue(HAS_MATCH, variable(packet), () => {
    const metrics = add("text.combine", {
      text: attach(variable(packet)), WFTextSeparator: "Custom", WFTextCustomSeparator: ",",
    }, "Combined Text");
    const body = add("gettext", {
      WFTextActionText: text(
        '{"schemaVersion":1,"source":"apple","timeZone":"', variable("Zeitzone"), '","dailyMetrics":[', metrics, "]}",
      ),
    }, "Text");
    const answer = add("downloadurl", {
      WFURL: text(ADDRESS), WFHTTPMethod: "POST", ShowHeaders: true,
      WFHTTPHeaders: headers([
        ["Authorization", text("Bearer ", variable("Schluessel"))],
        ["Content-Type", text("application/json")],
      ]),
      WFHTTPBodyType: "File", WFRequestVariable: attach(body),
    }, "Contents of URL");
    ifValue(NO_MATCH, valueOf("syncRunId", answer), () => {
      const message = valueOf("message", valueOf("error", answer));
      // Zeigt, was wirklich im Schlüsselfeld steht, ohne den Schlüssel zu verraten.
      const length = add("count", { WFCountType: "Characters", Input: attach(variable("Schluessel")) }, "Count");
      const sum = add("hash", { WFHashType: "SHA256", WFInput: text(variable("Schluessel")) }, "Hash");
      notify("Nicht angenommen: ", message, "\nSchlüssel: ", length, " Zeichen, Prüfsumme ", sum);
    });
    when(HAS_MATCH, text(valueOf("rejected", answer)), "index", () => {
      notify("Ein Wert wurde abgelehnt, weil er unmöglich erscheint.");
    });
  });
}

export const build = () => workflow(() => {
  // Muss die erste Aktion sein: Die Frage beim Hinzufügen füllt genau dieses Feld.
  setVariable("Schluessel", add("gettext", { WFTextActionText: "" }, "Text"));

  dates();
  setVariable("Tag", formatDate(variable("Gestern"), "yyyy-MM-dd"));
  setVariable("Zeitzone", formatDate(variable("Heute"), "VV"));

  steps();
  dayValue("Ruhepuls", "Resting Heart Rate", "count/min", true);
  dayValue("HRV", "Heart Rate Variability", "ms", true);
  addToPacket("Werte", "steps", variable("Schritte"));
  addToPacket("Werte", "resting_hr", variable("Ruhepuls"));
  addToPacket("Werte", "hrv_sdnn", variable("HRV"));
  send("Werte");

  // Zum Schluss und einzeln: Ohne Schlafdaten bricht iOS hier ab, der Rest ist dann schon gesendet.
  addToPacket("Schlaf", "sleep_minutes", sleepMinutes());
  send("Schlaf");
}, [{
  ActionIndex: 0, Category: "Parameter", ParameterKey: "WFTextActionText", DefaultValue: "",
  Text: "Füge deinen Schlüssel ein. Er beginnt mit ht_ und bleibt auf diesem iPhone.",
}]);

writeIfMain(import.meta.url, build);
