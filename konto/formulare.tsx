"use client";

import { type ReactNode, useActionState } from "react";
import { signIn, signOut } from "./aktionen";
import styles from "./konto.module.css";

export const Problem = ({ children }: { children?: string }) => (children ? <p id="problem" className={styles.problem} role="alert">{children}</p> : null);

/** Verknüpft ein Feld mit der Fehlermeldung, damit Vorleseprogramme sie nennen. */
export const fieldState = (error?: string) => (error ? { "aria-invalid": true, "aria-describedby": "problem" } : {});

/** Sperrt während des Sendens ohne „disabled“, sonst verlöre der Knopf den Tastaturfokus. */
export function SubmitButton({ pending, look = "primary", children }: { pending: boolean; look?: "primary" | "secondary" | "danger"; children: ReactNode }) {
  return <button className={styles[look]} aria-disabled={pending} onClick={(event) => pending && event.preventDefault()}>{children}</button>;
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

export function SignOutForm() {
  return (
    <form className={styles.form} action={signOut}>
      <button className={styles.secondary}>Abmelden</button>
    </form>
  );
}
