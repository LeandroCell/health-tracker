import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { answerInTime, createAuthClient } from "./supabase";

export async function getAuthClient() {
  const store = await cookies();
  return createAuthClient(
    (await headers()).get("host"),
    () => store.getAll(),
    (list) => {
      try {
        for (const { name, value, options } of list) store.set(name, value, options);
      } catch {
        // Beim Anzeigen einer Seite lassen sich keine Cookies setzen. Das hat proxy.ts schon erledigt.
      }
    },
  );
}

async function getPerson() {
  const supabase = await getAuthClient();
  // getClaims prüft die Echtheit des Tokens, getSession täte das nicht. Bei einer Störung erscheint app/error.tsx.
  const claims = (await answerInTime(supabase.auth.getClaims())).data?.claims;
  return claims ? { id: claims.sub, email: claims.email ?? "" } : null;
}

/** Für jede Seite mit persönlichen Daten: Ohne Anmeldung geht es zu /anmelden. */
export async function requirePerson() {
  return (await getPerson()) ?? redirect("/anmelden");
}

/** Für die Anmeldeseite: Wer schon angemeldet ist, kommt zum Konto. */
export async function requireSignedOut() {
  if (await getPerson()) redirect("/konto");
}
