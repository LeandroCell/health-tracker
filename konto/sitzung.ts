import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { answerInTime, createAuthClient } from "./supabase";

/** Wo eine Person bei der Anmeldung steht, und welche Seite dazu gehört. */
const PAGES = {
  signedOut: "/anmelden",
  needsSetup: "/anmelden/einrichten",
  needsCode: "/anmelden/code",
  signedIn: "/konto",
} as const;
type Step = keyof typeof PAGES;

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

async function getState(): Promise<{ step: Step; id: string; email: string }> {
  const supabase = await getAuthClient();
  // getClaims prüft die Echtheit des Tokens, getSession täte das nicht.
  const claims = (await answerInTime(supabase.auth.getClaims())).data?.claims;
  if (!claims) return { step: "signedOut", id: "", email: "" };
  const person = { id: claims.sub, email: claims.email ?? "" };
  if (claims.aal === "aal2") return { step: "signedIn", ...person };
  const { data, error } = await answerInTime(supabase.auth.mfa.listFactors());
  if (error) return { step: "signedOut", id: "", email: "" };
  return { step: data.totp.length > 0 ? "needsCode" : "needsSetup", ...person };
}

/** Leitet weiter, wenn die Person bei einem anderen Schritt der Anmeldung steht. Bei einer Störung erscheint app/error.tsx. */
export async function requireStep(expected: Step) {
  const { step, ...person } = await getState();
  if (step !== expected) redirect(PAGES[step]);
  return person;
}

/** Für jede Seite mit persönlichen Daten: nur mit Passwort und Code, sonst geht es zur Anmeldung. */
export const requirePerson = () => requireStep("signedIn");
