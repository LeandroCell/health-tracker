"use server";

import { redirect } from "next/navigation";
import { getAuthClient, requireStep } from "./sitzung";
import { answerInTime } from "./supabase";

type AuthProblem = { status?: number; code?: string; name: string };

const UNAVAILABLE = "Die Anmeldung ist gerade nicht erreichbar. Versuch es später noch einmal.";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Verständliche Meldung. Ins Protokoll kommt nur die Art des Fehlers, nie eine E-Mail oder ein Code. */
function explain(error: AuthProblem, expected: Record<string, string>) {
  if (error.code && expected[error.code]) return expected[error.code]!;
  if (error.status === 429) return "Zu viele Versuche. Warte ein paar Minuten.";
  console.error("Anmeldung:", error.code ?? error.name, error.status);
  return UNAVAILABLE;
}

export async function signIn(_: unknown, form: FormData): Promise<{ error: string; email: string }> {
  const email = text(form, "email").trim();
  const supabase = await getAuthClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: text(form, "password") });
  const wrong = "E-Mail oder Passwort stimmt nicht.";
  if (error) return { error: explain(error, { invalid_credentials: wrong, validation_failed: wrong }), email };
  redirect("/anmelden/code");
}

export async function startSetup(): Promise<{ error: string } | { qrCode: string; secret: string; uri: string }> {
  await requireStep("needsSetup");
  const { auth } = await getAuthClient();
  const factors = await auth.mfa.listFactors();
  if (factors.error) return { error: explain(factors.error, {}) };
  // Reste eines abgebrochenen Versuchs. Bestätigte Code-Apps gibt es bei diesem Schritt nicht.
  for (const { id, status } of factors.data.all) if (status === "unverified") await auth.mfa.unenroll({ factorId: id });
  const { data, error } = await auth.mfa.enroll({ factorType: "totp", friendlyName: "Code-App", issuer: "Health Tracker" });
  if (error) return { error: explain(error, {}) };
  return { qrCode: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri };
}

export async function verifyCode(_: unknown, form: FormData): Promise<{ error: string }> {
  const { auth } = await getAuthClient();
  const factors = await answerInTime(auth.mfa.listFactors()).catch(() => null);
  if (!factors) return { error: UNAVAILABLE };
  if (factors.error) redirect("/anmelden");
  // Gibt es eine bestätigte Code-App, zählt nur sie.
  const factor = factors.data.totp[0] ?? factors.data.all.find(({ factor_type }) => factor_type === "totp");
  if (!factor) redirect("/anmelden/einrichten");
  const wrong = "Der Code stimmt nicht oder ist abgelaufen. Nimm den nächsten aus der App.";
  const code = text(form, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: wrong };
  const { error } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { error: explain(error, { mfa_verification_failed: wrong, mfa_challenge_expired: wrong }) };
  redirect("/konto");
}

export async function signOut() {
  const { auth } = await getAuthClient();
  await auth.signOut({ scope: "local" }); // Andere Geräte bleiben angemeldet.
  redirect("/anmelden");
}
