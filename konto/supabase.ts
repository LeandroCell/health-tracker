// Bricht den Build ab, falls diese Datei je in den Browser gelangen würde.
import "server-only";
import { type GetAllCookies, type SetAllCookies, createServerClient } from "@supabase/ssr";

/** So lange bleibt ein Gerät ohne Nutzung angemeldet. Jede Erneuerung beginnt von vorn. */
const MAX_AGE = 30 * 24 * 60 * 60;

/**
 * Verbindung zur Anmeldung, für jede Anfrage neu. Läuft nur auf dem Server, deshalb sind die Cookies
 * für Skripte im Browser unsichtbar (httpOnly).
 */
export function createAuthClient(host: string | null, getAll: GetAllCookies, setAll: SetAllCookies) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL oder SUPABASE_PUBLISHABLE_KEY fehlt");
  // Nur auf dem eigenen Rechner gibt es kein HTTPS. Safari lehnt dort „secure“ ab.
  const secure = !/^localhost(:\d+)?$/.test(host ?? "");
  return createServerClient(url, key, {
    cookies: {
      getAll,
      // Die Bibliothek setzt immer 400 Tage, auch wenn cookieOptions etwas anderes sagt. 0 heißt löschen.
      setAll: (list, headers) => setAll(list.map((cookie) => (cookie.options.maxAge ? { ...cookie, options: { ...cookie.options, maxAge: MAX_AGE } } : cookie)), headers),
    },
    cookieOptions: { httpOnly: true, secure, sameSite: "lax" },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10_000) }) },
  });
}
