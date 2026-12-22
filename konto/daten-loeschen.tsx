"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { deleteData } from "./daten-aktionen";
import { fieldState, Problem, SubmitButton } from "./formulare";
import styles from "./konto.module.css";

async function run(_: unknown, form: FormData): ReturnType<typeof deleteData> {
  try {
    return await deleteData(form);
  } catch (error) {
    unstable_rethrow(error); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
    return { error: "Keine Verbindung. Sieh unter „Konto“ nach, ob es trotzdem geklappt hat." };
  }
}

export function DeleteForm() {
  const [state, action, pending] = useActionState(run, null);
  const note = useRef<HTMLParagraphElement>(null);
  const done = state && "done" in state;
  const error = !pending && state && "error" in state ? state.error : undefined;

  // Das Formular verschwindet. Ohne neuen Platz ginge der Tastaturfokus verloren.
  useEffect(() => {
    if (done) note.current?.focus();
  }, [done]);

  if (done) return <p ref={note} role="status" tabIndex={-1} className={styles.note}>Alle deine Daten sind gelöscht.</p>;
  return (
    <form className={styles.form} action={action}>
      <label htmlFor="word">Tippe zur Bestätigung „löschen“ ein</label>
      <input id="word" name="word" autoComplete="off" autoCapitalize="none" spellCheck={false} required {...fieldState(error)} />
      <Problem>{error}</Problem>
      <SubmitButton pending={pending} look="danger">Endgültig löschen</SubmitButton>
    </form>
  );
}
