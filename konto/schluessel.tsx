"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Problem, SubmitButton } from "./formulare";
import styles from "./konto.module.css";
import { createKey, revokeKey } from "./schluessel-aktionen";
import type { Key } from "./uebersicht";

const WARNING = "Schlüssel sperren? Der Kurzbefehl, in dem er steckt, kann danach nichts mehr senden. Das lässt sich nicht rückgängig machen.";

/** So beginnt auch die Prüfsumme, die der Kurzbefehl bei einer Absage nennt. */
const short = (hash: string) => hash.slice(0, 8);

export function Keys({ keys }: { keys: Key[] }) {
  const [created, create, creating] = useActionState(createKey, null);
  const [revoked, revoke, revoking] = useActionState(revokeKey, null);
  const revokedNote = useRef<HTMLParagraphElement>(null);
  const busy = creating || revoking;
  const fresh = created && "key" in created && keys.some(({ hash }) => hash === created.hash) ? created : null;

  // Der Knopf verschwindet mit dem Schlüssel. Ohne neuen Platz ginge der Tastaturfokus verloren.
  useEffect(() => {
    if (revoked && "hash" in revoked) revokedNote.current?.focus();
  }, [revoked]);

  return (
    <>
      {keys.length === 0 ? <p>Noch kein Schlüssel.</p> : (
        <ul className={styles.list} aria-label="Schlüssel">
          {keys.map(({ hash, created }) => (
            <li key={hash}>
              <div>
                <span>Erstellt am {created}</span>
                <span className={styles.detail}>Prüfsumme beginnt mit {short(hash)}</span>
              </div>
              <form className={styles.form} action={revoke} onSubmit={(event) => (busy || !window.confirm(WARNING)) && event.preventDefault()}>
                <input type="hidden" name="key" value={hash} />
                <button className={styles.secondary} aria-disabled={busy} aria-label={`Schlüssel ${short(hash)} sperren`}>Sperren</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {revoked && "hash" in revoked && !busy && <p ref={revokedNote} role="status" tabIndex={-1} className={styles.note}>Schlüssel {short(revoked.hash)} ist gesperrt.</p>}
      {revoked && "error" in revoked && !busy && <div className={styles.form}><Problem>{revoked.error}</Problem></div>}
      {fresh && <NewKey key={fresh.hash} value={fresh.key} />}
      <form className={styles.form} action={create}>
        <Problem>{created && "error" in created && !busy ? created.error : undefined}</Problem>
        <SubmitButton pending={busy} look={keys.length ? "secondary" : "primary"}>{keys.length ? "Weiteren Schlüssel erstellen" : "Schlüssel erstellen"}</SubmitButton>
      </form>
    </>
  );
}

function NewKey({ value }: { value: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => field.current?.focus(), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      field.current?.select(); // Dann eben von Hand kopieren.
    }
  }

  return (
    <div className={styles.form}>
      <label htmlFor="new-key">Dein neuer Schlüssel</label>
      <input id="new-key" ref={field} readOnly value={value} autoComplete="off" spellCheck={false} aria-describedby="new-key-hint" onFocus={(event) => event.target.select()} />
      <p id="new-key-hint">Er erscheint nur dieses eine Mal. Füge ihn jetzt im Kurzbefehl und im Passwortmanager ein.</p>
      <button type="button" className={styles.primary} onClick={copy}>{copied ? "Kopiert" : "Kopieren"}</button>
    </div>
  );
}
