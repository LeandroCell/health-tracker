import { DAYS_BACK, dayAt, nextTask, nextValues, nightWithoutPhases } from "../../../../empfang/faellig";
import { healthMetrics } from "../../../../empfang/messwerte";
import { isTimeZone } from "../../../../empfang/pruefen";
import { isTooFast, readAsked, readPhaseStarts, readSaved, saveAsked } from "../../../../empfang/speichern";
import { broken, checkKey, fail, logError, reply, unauthorized } from "../../../../empfang/zugang";

/** Sagt dem Kurzbefehl, was er als Nächstes schicken soll. Die Antwort enthält keine Messwerte. */
export async function GET(request: Request) {
  try {
    const access = await checkKey(request);
    if (!access) return unauthorized();
    const { searchParams } = new URL(request.url);
    const timeZone = searchParams.get("timeZone") ?? "";
    if (!isTimeZone(timeZone)) return fail(422, "VALIDATION_ERROR", "Falsche Form an Stelle „timeZone“.");
    const now = new Date();
    const rows = await readSaved(access.person, dayAt(now, timeZone, DAYS_BACK));
    const daysAgo = nextTask(rows, now, timeZone);
    // Ab Fassung 5 schickt der Kurzbefehl jeden Messwert, der hier steht. Mehr zu verlangen geht ohne neuen Kurzbefehl.
    if (!(Number(searchParams.get("version")) >= 5)) return reply(200, { daysAgo });
    // Ein älterer Tag kann für immer leer bleiben. Damit er die übrigen Messwerte nicht aufhält, kommen sie jede zweite Minute dran.
    const waits = daysAgo !== null && daysAgo > 1 && Math.floor(+now / 60_000) % 2 === 1;
    if (waits) {
      const values = await askForValues(access, now, timeZone);
      if (values) return reply(200, { daysAgo, ...values });
    }
    // Die erste Nacht beginnt am Abend davor.
    const readDaysAgo = daysAgo ?? nightWithoutPhases(rows, await readPhaseStarts(access.person, dayAt(now, timeZone, DAYS_BACK + 2)), now, timeZone);
    if (readDaysAgo !== null) return reply(200, { daysAgo, read: ["Sleep"], readDaysAgo, readAs: "rows" });
    return reply(200, { daysAgo, ...(await askForValues(access, now, timeZone)) });
  } catch (error) {
    return broken(error);
  }
}

/** Lässt Schritten und Schlaf unter der Bremse von 60 Übertragungen Platz. */
const ENOUGH = 40;

/** Alles Weitere aus Health, etwa Puls und Kalorien. Fehlen die Tabellen oder sind sie gestört, bleibt es beim Wichtigsten. */
async function askForValues({ keyHash, person }: { keyHash: string; person: string }, now: Date, timeZone: string) {
  try {
    if (await isTooFast(person, ENOUGH)) return null;
    const next = nextValues(await readAsked(person), healthMetrics.map(({ metric }) => metric), now, timeZone);
    if (!next || !(await saveAsked(keyHash, dayAt(now, timeZone, next.daysAgo), next.metrics))) return null;
    // In Spalten, denn der Puls hat hunderte Messungen am Tag. Einzeln gelesen bräuchte das iPhone Minuten.
    return { read: next.metrics.map((name) => healthMetrics.find(({ metric }) => metric === name)!.type), readDaysAgo: next.daysAgo, readAs: "columns" };
  } catch (error) {
    logError(error);
    return null;
  }
}
