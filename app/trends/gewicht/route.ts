import { page } from "../../../gewicht/seite";
import { requirePerson } from "../../../konto/sitzung";

/** Eine eigene Seite ohne den Rahmen der App: Der Tracker behält sein Aussehen und seine schwebende Leiste. */
export async function GET() {
  await requirePerson();
  return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
