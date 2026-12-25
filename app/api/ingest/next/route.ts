import { DAYS_BACK, dayAt, nextTask } from "../../../../empfang/faellig";
import { isTimeZone } from "../../../../empfang/pruefen";
import { readSaved } from "../../../../empfang/speichern";
import { broken, checkKey, fail, reply, unauthorized } from "../../../../empfang/zugang";

/** Sagt dem Kurzbefehl, was er als Nächstes schicken soll. Die Antwort enthält keine Messwerte. */
export async function GET(request: Request) {
  try {
    const access = await checkKey(request);
    if (!access) return unauthorized();
    const timeZone = new URL(request.url).searchParams.get("timeZone") ?? "";
    if (!isTimeZone(timeZone)) return fail(422, "VALIDATION_ERROR", "Falsche Form an Stelle „timeZone“.");
    const now = new Date();
    return reply(200, { daysAgo: nextTask(await readSaved(access.person, dayAt(now, timeZone, DAYS_BACK)), now, timeZone) });
  } catch (error) {
    return broken(error);
  }
}
