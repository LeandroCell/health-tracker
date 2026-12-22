// Baut den Kurzbefehl „Health lesen“ (Aufgabe 0.4) als unsignierte Datei.
// Er zeigt vier Werte von gestern an und sendet nichts.
// Aufruf: node shortcuts/health-lesen.mjs <Zieldatei>
import { add, dates, dayValue, sleepMinutes, steps, text, variable, workflow, writeIfMain } from "./bausteine.mjs";

export const build = () => workflow(() => {
  dates();
  steps();
  dayValue("Ruhepuls", "Resting Heart Rate", "count/min");
  dayValue("HRV", "Heart Rate Variability", "ms");
  const sleep = sleepMinutes();
  add("showresult", {
    Text: text(
      "Gestern\n\nSchritte: ", variable("Schritte"),
      "\nRuhepuls: ", variable("Ruhepuls"),
      "\nHRV (ms): ", variable("HRV"),
      "\nSchlaf (Minuten): ", sleep,
    ),
  });
});

writeIfMain(import.meta.url, build);
