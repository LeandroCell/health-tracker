"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Problem, SubmitButton } from "./formulare";
import styles from "./konto.module.css";
import { createKey, revokeKey } from "./schluessel-aktionen";
import type { Key } from "./uebersicht";

const WARNING = "Schlüssel sperren? Der Kurzbefehl, in dem er steckt, kann danach nichts mehr senden. Das lässt sich nicht rückgängig machen.";

/** So beginnt auch die Prüfsumme, die der Kurzbefehl bei einer Absage nennt. */
const short = (hash: string) => hash.slice(0, 8);

/** Der neue Schlüssel bleibt stehen, bis ein weiterer entsteht. Meldungen gelten nur für die letzte Aktion. */
type State = { fresh?: { key: string; hash: string }; revoked?: string; error?: string };

// Die Nachfrage steht hier und nicht in onSubmit: So kommt sie auch, wenn jemand tippt, während die Seite noch lädt.
async function run({ fresh }: State, form: FormData): Promise<State> {
  const revoking = form.has("key");
  if (revoking && !window.confirm(WARNING)) return { fresh };
  try {
    if (revoking) {
      const result = await revokeKey(form);
      return "error" in result ? { fresh, error: result.error } : { fresh, revoked: result.hash };
    }
    const result = await createKey();
    return "error" in result ? { fresh, error: result.error } : { fresh: result };
  } catch (error) {
    unstable_rethrow(error); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
    return { fresh, error: "Keine Verbindung. Lade die Seite neu und sieh nach, ob es trotzdem geklappt hat." };
  }
}

export function Keys({ keys }: { keys: Key[] }) {
  const [state, action, busy] = useActionState(run, {});
  const revokedNote = useRef<HTMLParagraphElement>(null);
  const fresh = keys.some(({ hash }) => hash === state.fresh?.hash) ? state.fresh : undefined;

  // Der Knopf verschwindet mit dem Schlüssel. Ohne neuen Platz ginge der Tastaturfokus verloren.
  useEffect(() => {
    if (state.revoked) revokedNote.current?.focus();
  }, [state]);

  return (
    <>
      {keys.length === 0 ? <p>Noch kein Schlüssel.</p> : (
        <ul role="list" className={styles.list} aria-label="Schlüssel">
          {keys.map(({ hash, created }) => (
            <li key={hash}>
              <div>
                <span>Erstellt am {created}</span>
                <span className={styles.detail}>Prüfsumme beginnt mit {short(hash)}</span>
              </div>
              <form className={styles.form} action={action} onSubmit={(event) => busy && event.preventDefault()}>
                <input type="hidden" name="key" value={hash} />
                <button className={styles.secondary} aria-disabled={busy} aria-label={`Schlüssel ${short(hash)} sperren`}>Sperren</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {state.revoked && !busy && <p ref={revokedNote} role="status" tabIndex={-1} className={styles.note}>Schlüssel {short(state.revoked)} ist gesperrt.</p>}
      {state.error && !busy && <div className={styles.form}><Problem>{state.error}</Problem></div>}
      {fresh && <NewKey key={fresh.hash} value={fresh.key} />}
      <form className={styles.form} action={action}>
        <SubmitButton pending={busy} look={keys.length ? "secondary" : "primary"}>{keys.length ? "Weiteren Schlüssel erstellen" : "Schlüssel erstellen"}</SubmitButton>
      </form>
    </>
  );
}

function NewKey({ value }: { value: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  useEffect(() => field.current?.focus(), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNote("Kopiert.");
    } catch {
      field.current?.select();
      setNote("Das Kopieren ging nicht. Der Schlüssel ist markiert, kopiere ihn von Hand.");
    }
  }

  return (
    <div className={styles.form}>
      <label htmlFor="new-key">Dein neuer Schlüssel</label>
      <input id="new-key" ref={field} readOnly value={value} autoComplete="off" spellCheck={false} aria-describedby="new-key-hint" onFocus={(event) => event.target.select()} />
      <p id="new-key-hint">Er erscheint nur dieses eine Mal. Füge ihn jetzt im Kurzbefehl und im Passwortmanager ein.</p>
      <button type="button" className={styles.primary} onClick={copy}>Kopieren</button>
      <p role="status" className={styles.note}>{note}</p>
    </div>
  );
}
