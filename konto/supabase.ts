// Bricht den Build ab, falls diese Datei je in den Browser gelangen würde.
import "server-only";
import { type GetAllCookies, type SetAllCookies, createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";

/** So lange bleibt ein Gerät ohne Nutzung angemeldet. Jede Erneuerung beginnt von vorn. */
const MAX_AGE = 30 * 24 * 60 * 60;

/** Supabase antwortet nicht. Das heißt nicht „abgemeldet“: Die Anmeldung gilt nach der Störung weiter. */
export class AuthUnavailable extends Error {
  constructor() {
    super("Anmeldung nicht erreichbar");
    this.name = "AuthUnavailable";
  }
}

/** Wartet höchstens vier Sekunden. Die Bibliothek allein würde bei einer Störung bis zu 30 Sekunden lang wiederholen. */
export async function answerInTime<T extends { error: unknown }>(request: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AuthUnavailable()), 4_000);
  });
  try {
    const result = await Promise.race([request, deadline]);
    if (isAuthRetryableFetchError(result.error)) throw new AuthUnavailable();
    return result;
  } finally {
    clearTimeout(timer);
  }
}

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
