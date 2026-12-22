"use server";

import { redirect } from "next/navigation";
import { getAuthClient } from "./sitzung";

type AuthProblem = { status?: number; code?: string; name: string };

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Verständliche Meldung. Ins Protokoll kommt nur die Art des Fehlers, nie eine E-Mail oder ein Passwort. */
function explain(error: AuthProblem, expected: Record<string, string>) {
  if (error.code && expected[error.code]) return expected[error.code]!;
  if (error.status === 429) return "Zu viele Versuche. Warte ein paar Minuten.";
  console.error("Anmeldung:", error.code ?? error.name, error.status);
  return "Die Anmeldung ist gerade nicht erreichbar. Versuch es später noch einmal.";
}

export async function signIn(_: unknown, form: FormData): Promise<{ error: string; email: string }> {
  const email = text(form, "email").trim();
  const supabase = await getAuthClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: text(form, "password") });
  const wrong = "E-Mail oder Passwort stimmt nicht.";
  if (error) return { error: explain(error, { invalid_credentials: wrong, validation_failed: wrong }), email };
  redirect("/konto");
}

export async function signOut() {
  const { auth } = await getAuthClient();
  await auth.signOut({ scope: "local" }); // Andere Geräte bleiben angemeldet.
  redirect("/anmelden");
}
