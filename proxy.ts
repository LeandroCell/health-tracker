import { type NextRequest, NextResponse } from "next/server";
import { createAuthClient } from "./konto/supabase";

/**
 * Erneuert eine abgelaufene Anmeldung, bevor die Seite entsteht, denn Seiten können keine Cookies setzen.
 * Ob jemand eine Seite sehen darf, entscheidet requirePerson() in der Seite selbst, nicht diese Datei.
 */
export async function proxy(request: NextRequest) {
  if (!request.cookies.getAll().some(({ name }) => name.startsWith("sb-"))) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createAuthClient(
    request.headers.get("host"),
    () => request.cookies.getAll(),
    (list, headers) => {
      for (const { name, value } of list) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of list) response.cookies.set(name, value, options);
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    },
  );
  await supabase.auth.getClaims();
  return response;
}

// Alle Seiten, aber weder der Empfang noch Dateien.
export const config = { matcher: "/((?!api/|_next/|.*\\..*).*)" };
