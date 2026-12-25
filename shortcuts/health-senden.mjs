// Baut den Kurzbefehl „Health senden“ (Aufgaben 0.6 und 1.7) als unsignierte Datei.
// Er fragt den Empfang, was fehlt, und schickt genau das: die letzte Nacht oder einen Tag. Er meldet sich nur bei Problemen.
// Der Schlüssel steht nicht in der Datei. Das iPhone fragt beim Hinzufügen danach.
// Aufruf: node shortcuts/health-senden.mjs <Zieldatei>
import {
  add, append, attach, dayValue, findSleep, HAS_MATCH, ifValue, NO_MATCH, setVariable, shiftDate, sleepMinutes,
  sleepWindow, steps, text, variable, when, workflow, writeIfMain,
} from "./bausteine.mjs";

export const ADDRESS = "https://health-tracker-mein-name.vercel.app/api/ingest";
// 0 heißt „keine Messung“ und wird nicht gesendet.
export const NUMBER_PATTERN = "^(?=.*[1-9])[0-9]+([.,][0-9]+)?$";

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
const authorization = () => ["Authorization", text("Bearer ", variable("Schluessel"))];

/** Meldet eine Absage des Empfangs. */
function refused(answer) {
  const message = valueOf("message", valueOf("error", answer));
  // Zeigt, was wirklich im Schlüsselfeld steht, ohne den Schlüssel zu verraten.
  const length = add("count", { WFCountType: "Characters", Input: attach(variable("Schluessel")) }, "Count");
  const sum = add("hash", { WFHashType: "SHA256", WFInput: text(variable("Schluessel")) }, "Hash");
  notify("Nicht angenommen: ", message, "\nSchlüssel: ", length, " Zeichen, Prüfsumme ", sum);
}

/** Fragt, was fehlt: 0 für die letzte Nacht, 1 bis 7 für einen ganzen Tag, sonst nichts. */
function askNext() {
  const answer = add("downloadurl", {
    WFURL: text(`${ADDRESS}/next?timeZone=`, variable("Zeitzone")), WFHTTPMethod: "GET", ShowHeaders: true,
    WFHTTPHeaders: headers([authorization()]),
  }, "Contents of URL");
  ifValue(HAS_MATCH, valueOf("error", answer), () => refused(answer));
  setVariable("Aufgabe", valueOf("daysAgo", answer));
}

const whenTask = (pattern, inner) => when(HAS_MATCH, text(variable("Aufgabe")), pattern, inner);

/** Führt `inner` für die Aufgabe aus, die gerade dran ist. Feste Zahlen, weil sie in diesen Aktionen auf dem iPhone geprüft sind. */
function forTask(inner) {
  for (let ago = 0; ago <= 7; ago++) whenTask(`^${ago}$`, () => inner(ago));
}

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
      WFHTTPHeaders: headers([authorization(), ["Content-Type", text("application/json")]]),
      WFHTTPBodyType: "File", WFRequestVariable: attach(body),
    }, "Contents of URL");
    ifValue(NO_MATCH, valueOf("syncRunId", answer), () => refused(answer));
    when(HAS_MATCH, text(valueOf("rejected", answer)), "index", () => {
      notify("Ein Wert wurde abgelehnt, weil er unmöglich erscheint.");
    });
  });
}

export const build = () => workflow(() => {
  // Muss die erste Aktion sein: Die Frage beim Hinzufügen füllt genau dieses Feld.
  setVariable("Schluessel", add("gettext", { WFTextActionText: "" }, "Text"));

  const now = add("date", { WFDateActionMode: "Current Date" }, "Date");
  setVariable("Zeitzone", formatDate(now, "VV"));
  askNext();

  // Die Bausteine rechnen mit dem Tag von „Gestern“ bis „Heute“. Hier ist das der Tag, der fehlt.
  setVariable("Mitternacht", add("adjustdate", { WFAdjustOperation: "Get Start of Day", WFDate: text(now) }, "Adjusted Date"));
  const midnight = (ago) =>
    ago === 0 ? variable("Mitternacht") : shiftDate(variable("Mitternacht"), ago < 0 ? "Add" : "Subtract", String(Math.abs(ago)), "days");
  forTask((ago) => {
    setVariable("Gestern", midnight(ago));
    setVariable("Heute", midnight(ago - 1));
  });
  whenTask("^[0-7]$", () => {
    setVariable("Tag", formatDate(variable("Gestern"), "yyyy-MM-dd"));
    sleepWindow();
  });

  whenTask("^[1-7]$", () => {
    steps();
    dayValue("Ruhepuls", "Resting Heart Rate", "count/min", true);
    dayValue("HRV", "Heart Rate Variability", "ms", true);
    addToPacket("Werte", "steps", variable("Schritte"));
    addToPacket("Werte", "resting_hr", variable("Ruhepuls"));
    addToPacket("Werte", "hrv_sdnn", variable("HRV"));
    send("Werte");
  });

  // Zum Schluss und einzeln: Ohne Schlafdaten bricht iOS hier ab, der Rest ist dann schon gesendet.
  forTask((ago) => setVariable("Naechte", findSleep(ago + 2)));
  whenTask("^[0-7]$", () => {
    addToPacket("Schlaf", "sleep_minutes", sleepMinutes(variable("Naechte")));
    send("Schlaf");
  });
}, [{
  ActionIndex: 0, Category: "Parameter", ParameterKey: "WFTextActionText", DefaultValue: "",
  Text: "Füge deinen Schlüssel ein. Er beginnt mit ht_ und bleibt auf diesem iPhone.",
}]);

writeIfMain(import.meta.url, build);
