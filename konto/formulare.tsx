"use client";

import { type ReactNode, useActionState, useEffect, useRef } from "react";
import { signIn, signOut, startSetup, verifyCode } from "./aktionen";
import styles from "./konto.module.css";

const Problem = ({ children }: { children?: string }) => (children ? <p id="problem" className={styles.problem} role="alert">{children}</p> : null);

/** Verknüpft ein Feld mit der Fehlermeldung, damit Vorleseprogramme sie nennen. */
const fieldState = (error?: string) => (error ? { "aria-invalid": true, "aria-describedby": "problem" } : {});

/** Sperrt während des Sendens ohne „disabled“, sonst verlöre der Knopf den Tastaturfokus. */
function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return <button className={styles.primary} aria-disabled={pending} onClick={(event) => pending && event.preventDefault()}>{children}</button>;
}

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, null);
  const error = pending ? undefined : state?.error;
  return (
    <form className={styles.form} action={action}>
      <label htmlFor="email">E-Mail</label>
      <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.email} {...fieldState(error)} />
      <label htmlFor="password">Passwort</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required {...fieldState(error)} />
      <Problem>{error}</Problem>
      <SubmitButton pending={pending}>Anmelden</SubmitButton>
    </form>
  );
}

export function CodeForm() {
  const [state, action, pending] = useActionState(verifyCode, null);
  const error = pending ? undefined : state?.error;
  return (
    <form className={styles.form} action={action}>
      <label htmlFor="code">Code</label>
      <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required {...fieldState(error)} />
      <Problem>{error}</Problem>
      <SubmitButton pending={pending}>Weiter</SubmitButton>
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState(startSetup, null);
  const instructions = useRef<HTMLParagraphElement>(null);
  const ready = state && "qrCode" in state;
  // Der Knopf verschwindet. Tastatur und Vorleseprogramm machen bei der Anleitung weiter.
  useEffect(() => {
    if (ready) instructions.current?.focus();
  }, [ready]);

  if (!ready) {
    return (
      <form className={styles.form} action={action}>
        <Problem>{pending ? undefined : state?.error}</Problem>
        <SubmitButton pending={pending}>QR-Code anzeigen</SubmitButton>
      </form>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- Das Bild steckt schon in der Adresse, es gibt nichts zu optimieren. */}
      <img className={styles.qr} src={state.qrCode} alt="QR-Code für die Code-App" />
      <p ref={instructions} tabIndex={-1}>Scanne den Code mit deiner Code-App. Bist du gerade am Handy, geht es ohne Scannen:</p>
      <p><a href={state.uri}>In Code-App öffnen</a></p>
      <p>Oder gib diesen Schlüssel in der App ein: <code className={styles.secret}>{state.secret}</code></p>
      <CodeForm />
      <p className={styles.hint}>Klappt es auch mit einem neuen Code nicht? Lade die Seite neu und scanne den neuen QR-Code.</p>
    </>
  );
}

export function SignOutForm({ label }: { label: string }) {
  return (
    <form className={styles.form} action={signOut}>
      <button className={styles.secondary}>{label}</button>
    </form>
  );
}
