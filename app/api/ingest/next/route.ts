import { DAYS_BACK, dayAt, nextTask } from "../../../../empfang/faellig";
import { isTimeZone } from "../../../../empfang/pruefen";
import { readSaved } from "../../../../empfang/speichern";
import { broken, checkKey, fail, reply, unauthorized } from "../../../../empfang/zugang";

/** Sagt dem Kurzbefehl, was er als Nächstes schicken soll. Die Antwort enthält keine Messwerte. */
export async function GET(request: Request) {
  try {
    const access = await checkKey(request);
    if (!access) return unauthorized();
    const { searchParams } = new URL(request.url);
    const timeZone = searchParams.get("timeZone") ?? "";
    if (!isTimeZone(timeZone)) return fail(422, "VALIDATION_ERROR", "Falsche Form an Stelle „timeZone“.");
    const now = new Date();
    const daysAgo = nextTask(await readSaved(access.person, dayAt(now, timeZone, DAYS_BACK)), now, timeZone);
    // Ab Fassung 5 schickt der Kurzbefehl jeden Messwert, der hier steht. Mehr zu verlangen geht ohne neuen Kurzbefehl.
    const canRead = Number(searchParams.get("version")) >= 5 && daysAgo !== null;
    return reply(200, { daysAgo, ...(canRead && { read: ["Sleep"], readDaysAgo: daysAgo, readAs: "rows" }) });
  } catch (error) {
    return broken(error);
  }
}
