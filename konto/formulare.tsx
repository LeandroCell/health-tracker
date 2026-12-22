"use client";

import { useActionState } from "react";
import { signIn, signOut, startSetup, verifyCode } from "./aktionen";
import styles from "./konto.module.css";

const Problem = ({ children }: { children?: string }) => (children ? <p className={styles.problem} role="alert">{children}</p> : null);

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form className={styles.form} action={action}>
      <label htmlFor="email">E-Mail</label>
      <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.email} />
      <label htmlFor="password">Passwort</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      <Problem>{pending ? undefined : state?.error}</Problem>
      <button className={styles.primary} disabled={pending}>Anmelden</button>
    </form>
  );
}

export function CodeForm() {
  const [state, action, pending] = useActionState(verifyCode, null);
  return (
    <form className={styles.form} action={action}>
      <label htmlFor="code">Code</label>
      <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
      <Problem>{pending ? undefined : state?.error}</Problem>
      <button className={styles.primary} disabled={pending}>Weiter</button>
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState(startSetup, null);
  if (!state || "error" in state) {
    return (
      <form className={styles.form} action={action}>
        <Problem>{pending ? undefined : state?.error}</Problem>
        <button className={styles.primary} disabled={pending}>QR-Code anzeigen</button>
      </form>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- Das Bild steckt schon in der Adresse, es gibt nichts zu optimieren. */}
      <img className={styles.qr} src={state.qrCode} alt="QR-Code für die Code-App" />
      <p>Scanne den Code mit deiner Code-App. Bist du gerade am Handy, geht es ohne Scannen:</p>
      <p><a href={state.uri}>In Code-App öffnen</a></p>
      <p>Oder gib diesen Schlüssel in der App ein: <code className={styles.secret}>{state.secret}</code></p>
      <CodeForm />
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
