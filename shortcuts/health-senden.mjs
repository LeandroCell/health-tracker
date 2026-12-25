// Baut den Kurzbefehl „Health senden“ (Aufgaben 0.6 und 1.7) als unsignierte Datei.
// Er fragt den Empfang, was fehlt, und schickt genau das: die letzte Nacht oder einen Tag. Er meldet sich nur bei Problemen.
// Mit `read` kann der Empfang außerdem jeden Messwert aus health-werte.mjs verlangen. Der Kurzbefehl schickt ihn unverändert,
// gerechnet wird auf dem Server. So kommen neue Auswertungen dazu, ohne dass jemand den Kurzbefehl ersetzen muss.
// Der Schlüssel steht nicht in der Datei. Das iPhone fragt beim Hinzufügen danach.
// Aufruf: node shortcuts/health-senden.mjs <Zieldatei>
import {
  add, append, attach, betweenYesterdayAndToday, clearVariable, dayValue, detail, findSamples, findSleep, forEach, HAS_MATCH,
  ifText, ifValue, joinLines, lastDays, line, NO_MATCH, setVariable, shiftDate, sleepMinutes, sleepWindow, steps, text, variable,
  when, workflow, writeIfMain,
} from "./bausteine.mjs";
import { CATEGORIES, QUANTITIES } from "./health-werte.mjs";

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
    WFURL: text(`${ADDRESS}/next?version=5&timeZone=`, variable("Zeitzone")), WFHTTPMethod: "GET", ShowHeaders: true,
    WFHTTPHeaders: headers([authorization()]),
  }, "Contents of URL");
  ifValue(HAS_MATCH, valueOf("error", answer), () => refused(answer));
  setVariable("Aufgabe", valueOf("daysAgo", answer));
  setVariable("Lesen", valueOf("read", answer));
  setVariable("LesenTag", valueOf("readDaysAgo", answer));
  setVariable("LesenArt", valueOf("readAs", answer));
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

const GROUP = 13;
const escapePattern = (name) => name.replace(/[+:]/g, "\\$&");

/** Sucht den verlangten Messwert. iOS erlaubt hier keine Variable, deshalb steht jeder Name fest im Kurzbefehl. */
function findType(names, dateFilter) {
  for (let from = 0; from < names.length; from += GROUP) {
    const group = names.slice(from, from + GROUP);
    // Erst die Gruppe, dann der Name: spart je Messwert rund 150 Vergleiche.
    when(HAS_MATCH, text(variable("Typ")), `^(${group.map(escapePattern).join("|")})$`, () => {
      for (const name of group) ifText("Typ", name, () => setVariable("Proben", findSamples(name, dateFilter)));
    });
  }
}

const isoDate = (ref) => formatDate(ref, "yyyy-MM-dd'T'HH:mm:ssXXX");
const COLUMNS = ["Start Date", "End Date", "Value", "Unit", "Source"];
const cells = (sample) => COLUMNS.map((name) => {
  const cell = detail(sample, name);
  return name.endsWith("Date") ? isoDate(cell) : cell;
});

/** Schickt alle verlangten Messwerte, jeden einzeln und unverändert. Bricht iOS bei einem ab, sind die davor gesendet. */
function sendRaw() {
  forEach(variable("Lesen"), (type) => {
    setVariable("Typ", type);
    clearVariable("Proben");
    clearVariable("Zeilen");
    clearVariable("Inhalt");
    findType(QUANTITIES, betweenYesterdayAndToday);
    // Der Filter „liegt zwischen“ findet bei Ereignissen nichts. Der Empfang sortiert die übrigen Tage aus.
    findType(CATEGORIES, lastDays(8));
    ifText("Typ", "Sleep", () => forTask((ago) => setVariable("Proben", findSleep(ago + 2))));

    ifValue(HAS_MATCH, variable("Proben"), () => {
      // Zwei Wege: „rows“ liest Messung für Messung, „columns“ alle auf einmal. Der Empfang wählt.
      ifText("LesenArt", "rows", () => forEach(variable("Proben"), (sample) => {
        const [start, end, value, unit, source] = cells(sample);
        append("Zeilen", line(start, "\t", end, "\t", value, "\t", unit, "\t", source));
      }, 2));
      ifValue(HAS_MATCH, variable("Zeilen"), () => setVariable("Inhalt", joinLines(variable("Zeilen"))));
      ifText("LesenArt", "columns", () => {
        const parts = cells(variable("Proben")).flatMap((cell) => ["\n---\n", joinLines(cell)]);
        setVariable("Inhalt", line(...parts));
      });
    });

    const body = line(
      "type: ", variable("Typ"), "\nday: ", variable("Tag"), "\ntimeZone: ", variable("Zeitzone"), "\nas: ", variable("LesenArt"),
      "\n\n", variable("Inhalt"),
    );
    const answer = add("downloadurl", {
      WFURL: text(`${ADDRESS}/health`), WFHTTPMethod: "POST", ShowHeaders: true,
      WFHTTPHeaders: headers([authorization(), ["Content-Type", text("text/plain")]]),
      WFHTTPBodyType: "File", WFRequestVariable: attach(body),
    }, "Contents of URL");
    ifValue(HAS_MATCH, valueOf("error", answer), () => refused(answer));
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
  const setDay = () => {
    forTask((ago) => {
      setVariable("Gestern", midnight(ago));
      setVariable("Heute", midnight(ago - 1));
    });
    whenTask("^[0-7]$", () => {
      setVariable("Tag", formatDate(variable("Gestern"), "yyyy-MM-dd"));
      sleepWindow();
    });
  };
  setDay();

  whenTask("^[1-7]$", () => {
    steps();
    dayValue("Ruhepuls", "Resting Heart Rate", "count/min", true);
    dayValue("HRV", "Heart Rate Variability", "ms", true);
    addToPacket("Werte", "steps", variable("Schritte"));
    addToPacket("Werte", "resting_hr", variable("Ruhepuls"));
    addToPacket("Werte", "hrv_sdnn", variable("HRV"));
    send("Werte");
  });

  // Kommen die Schlafphasen, rechnet der Empfang die Dauer daraus. Sonst schickt der Kurzbefehl sie selbst.
  // Einzeln und nach den Tageswerten: Ohne Schlafdaten bricht iOS hier ab, der Rest ist dann schon gesendet.
  ifValue(NO_MATCH, variable("Lesen"), () => {
    forTask((ago) => setVariable("Naechte", findSleep(ago + 2)));
    whenTask("^[0-7]$", () => {
      addToPacket("Schlaf", "sleep_minutes", sleepMinutes(variable("Naechte")));
      send("Schlaf");
    });
  });

  ifValue(HAS_MATCH, variable("Lesen"), () => {
    setVariable("Aufgabe", variable("LesenTag"));
    setDay();
    sendRaw();
  });
}, [{
  ActionIndex: 0, Category: "Parameter", ParameterKey: "WFTextActionText", DefaultValue: "",
  Text: "Füge deinen Schlüssel ein. Er beginnt mit ht_ und bleibt auf diesem iPhone.",
}]);

writeIfMain(import.meta.url, build);
