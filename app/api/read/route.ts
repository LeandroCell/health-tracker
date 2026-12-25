import { StorageError } from "../../../empfang/speichern";
import { fail, unauthorized } from "../../../empfang/zugang";
import { parsePeriod, readKeyHash, readValues } from "../../../konto/lesezugang";

/** Gibt einem eigenen Programm die Werte der Person, der der Leseschlüssel gehört. Format: contracts/README.md. */
export async function GET(request: Request) {
  try {
    const keyHash = readKeyHash(request);
    if (!keyHash) return unauthorized();
    const period = parsePeriod(new URL(request.url).searchParams);
    if ("error" in period) return fail(422, "VALIDATION_ERROR", period.error);
    const values = await readValues(keyHash, period);
    if (!values) return unauthorized();
    if (values === "limited") return fail(429, "RATE_LIMITED", "Zu viele Abrufe. Bitte in zehn Minuten noch einmal versuchen.");
    // Als Datenstrom, denn fertige Antworten begrenzt Vercel auf 4,5 MB.
    return new Response(new Blob([JSON.stringify(values)]).stream(), { headers: { "cache-control": "no-store", "content-type": "application/json" } });
  } catch (error) {
    // Fremde Fehlertexte können Werte enthalten, deshalb nur ihre Art.
    console.error("Lesezugang:", error instanceof StorageError ? error.message : error instanceof Error ? error.name : "unbekannter Fehler");
    return fail(500, "INTERNAL_ERROR", "Serverfehler. Bitte später noch einmal versuchen.");
  }
}
