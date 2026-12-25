import { unlockAll } from "../../../gewicht/schloss";
import { explain } from "../../../konto/fehler";
import { getAuthClient, requirePerson } from "../../../konto/sitzung";

const HEADERS = { "cache-control": "private, no-store" };

/** Alle eigenen Daten als Datei. Welche das sind, entscheidet die Datenbank anhand der Anmeldung. */
export async function GET() {
  try {
    const { email } = await requirePerson();
    const supabase = await getAuthClient();
    const { data, error } = await supabase.rpc("export_my_data");
    if (error) throw error;
    if (data.weight_photos) data.weight_photos = unlockAll(data.weight_photos);
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
    const file = new Blob([JSON.stringify({ konto: email, erstellt: new Date().toISOString(), daten: data }, null, 2)]);
    // Als Datenstrom, denn fertige Antworten begrenzt Vercel auf 4,5 MB.
    return new Response(file.stream(), {
      headers: { ...HEADERS, "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="health-tracker-${day}.json"` },
    });
  } catch (error) {
    explain("Herunterladen", error);
    // Zurück zur Seite, denn als App auf dem Home-Bildschirm gibt es keinen Zurück-Knopf.
    return new Response(null, { status: 303, headers: { ...HEADERS, location: "/konto?download=fehler#daten" } });
  }
}
