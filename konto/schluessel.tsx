"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Problem, SubmitButton } from "./formulare";
import styles from "./konto.module.css";
import { createKey, createReadKey, revokeKey, revokeReadKey } from "./schluessel-aktionen";
import type { Key } from "./uebersicht";

const kinds = {
  send: {
    create: createKey, revoke: revokeKey, id: "new-key", word: "Schlüssel", list: "Schlüssel",
    empty: "Noch kein Schlüssel.", first: "Schlüssel erstellen", more: "Weiteren Schlüssel erstellen", field: "Dein neuer Schlüssel",
    warning: "Schlüssel sperren? Der Kurzbefehl, in dem er steckt, kann danach nichts mehr senden. Das lässt sich nicht rückgängig machen.",
    hint: "Er erscheint nur dieses eine Mal. Füge ihn jetzt im Kurzbefehl und im Passwortmanager ein.",
  },
  read: {
    create: createReadKey, revoke: revokeReadKey, id: "new-read-key", word: "Lesezugang", list: "Lesezugänge",
    empty: "Noch kein Lesezugang.", first: "Lesezugang erstellen", more: "Weiteren Lesezugang erstellen", field: "Dein neuer API-Schlüssel zum Lesen",
    warning: "Lesezugang sperren? Das Programm, in dem er steckt, bekommt danach keine Werte mehr. Was es schon gespeichert hat, bleibt dort. Das lässt sich nicht rückgängig machen.",
    hint: "Er erscheint nur dieses eine Mal. Trage ihn jetzt in dein Programm und in den Passwortmanager ein. Wer ihn hat, kann deine Werte lesen.",
  },
};
type Kind = keyof typeof kinds;

/** So beginnt auch die Prüfsumme, die der Kurzbefehl bei einer Absage nennt. */
const short = (hash: string) => hash.slice(0, 8);

/** Der neue Schlüssel bleibt stehen, bis ein weiterer entsteht. Meldungen gelten nur für die letzte Aktion. */
type State = { fresh?: { key: string; hash: string }; revoked?: string; error?: string };

// Die Nachfrage steht hier und nicht in onSubmit: So kommt sie auch, wenn jemand tippt, während die Seite noch lädt.
async function run(kind: Kind, { fresh }: State, form: FormData): Promise<State> {
  const { create, revoke, warning } = kinds[kind];
  const revoking = form.has("key");
  if (revoking && !window.confirm(warning)) return { fresh };
  try {
    if (revoking) {
      const result = await revoke(form);
      return "error" in result ? { fresh, error: result.error } : { fresh, revoked: result.hash };
    }
    const result = await create();
    return "error" in result ? { fresh, error: result.error } : { fresh: result };
  } catch (error) {
    unstable_rethrow(error); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
    return { fresh, error: "Keine Verbindung. Lade die Seite neu und sieh nach, ob es trotzdem geklappt hat." };
  }
}

export function Keys({ keys, kind }: { keys: Key[]; kind: Kind }) {
  const texts = kinds[kind];
  const [state, action, busy] = useActionState((state: State, form: FormData) => run(kind, state, form), {});
  const revokedNote = useRef<HTMLParagraphElement>(null);
  const fresh = keys.some(({ hash }) => hash === state.fresh?.hash) ? state.fresh : undefined;

  // Der Knopf verschwindet mit dem Schlüssel. Ohne neuen Platz ginge der Tastaturfokus verloren.
  useEffect(() => {
    if (state.revoked) revokedNote.current?.focus();
  }, [state]);

  return (
    <>
      {keys.length === 0 ? <p>{texts.empty}</p> : (
        <ul role="list" className={styles.list} aria-label={texts.list}>
          {keys.map(({ hash, created, used }) => (
            <li key={hash}>
              <div>
                <span>Erstellt am {created}</span>
                {used && <span>{used}</span>}
                <span className={styles.detail}>Prüfsumme beginnt mit {short(hash)}</span>
              </div>
              <form className={styles.form} action={action} onSubmit={(event) => busy && event.preventDefault()}>
                <input type="hidden" name="key" value={hash} />
                <button className={styles.secondary} aria-disabled={busy} aria-label={`${texts.word} ${short(hash)} sperren`}>Sperren</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {state.revoked && !busy && <p ref={revokedNote} role="status" tabIndex={-1} className={styles.note}>{texts.word} {short(state.revoked)} ist gesperrt.</p>}
      {state.error && !busy && <div className={styles.form}><Problem>{state.error}</Problem></div>}
      {fresh && <NewKey key={fresh.hash} value={fresh.key} {...texts} />}
      <form className={styles.form} action={action}>
        <SubmitButton pending={busy} look={keys.length ? "secondary" : "primary"}>{keys.length ? texts.more : texts.first}</SubmitButton>
      </form>
    </>
  );
}

function NewKey({ value, id, field: label, hint }: { value: string; id: string; field: string; hint: string }) {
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
      <label htmlFor={id}>{label}</label>
      <input id={id} ref={field} readOnly value={value} autoComplete="off" spellCheck={false} aria-describedby={`${id}-hint`} onFocus={(event) => event.target.select()} />
      <p id={`${id}-hint`}>{hint}</p>
      <button type="button" className={styles.primary} onClick={copy}>Kopieren</button>
      <p role="status" className={styles.note}>{note}</p>
    </div>
  );
}
