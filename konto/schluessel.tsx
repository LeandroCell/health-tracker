"use client";

import { unstable_rethrow } from "next/navigation";
import { type ComponentProps, type ReactNode, useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Actions, Button, Card, Field, List, Notice, Row, Section } from "../ui/bausteine";
import styles from "./einstellungen.module.css";
import { createKey, createReadKey, revokeKey, revokeReadKey } from "./schluessel-aktionen";
import type { Key } from "./uebersicht";

const kinds = {
  send: {
    title: "Schlüssel für den Kurzbefehl",
    footnote: "Gib einen Schlüssel niemandem. Lehnt die App den Kurzbefehl ab, nennt er eine Prüfsumme. Sie beginnt mit den acht Zeichen, die hier hinter „Schlüssel“ stehen.",
    create: createKey, revoke: revokeKey, word: "Schlüssel", list: "Schlüssel",
    icon: "sync", empty: "Noch kein Schlüssel", about: "Mit einem Schlüssel sendet der Kurzbefehl Werte in dein Konto.", first: "Schlüssel erstellen", more: "Weiteren Schlüssel erstellen", field: "Dein neuer Schlüssel",
    warning: "Schlüssel sperren? Der Kurzbefehl, in dem er steckt, kann danach nichts mehr senden. Das lässt sich nicht rückgängig machen.",
    hint: "Er erscheint nur dieses eine Mal. Füge ihn jetzt im Kurzbefehl und im Passwortmanager ein.",
  },
  read: {
    title: "Lesezugang für andere Programme",
    footnote: "Jeder Lesezugang gibt alles heraus, was du in der App gespeichert hast, auch dein Tagebuch, deine Notizen und deine Gewohnheiten. Das gilt auch für schon erstellte. Fotos, Schlüssel und deine E-Mail-Adresse bekommt kein Programm.",
    create: createReadKey, revoke: revokeReadKey, word: "Lesezugang", list: "Lesezugänge",
    icon: "lock", empty: "Noch kein Lesezugang", about: "Mit einem API-Schlüssel liest ein eigenes Programm alle deine Daten, etwa ein Dashboard. Ändern kann es nichts.", first: "Lesezugang erstellen", more: "Weiteren Lesezugang erstellen", field: "Dein neuer API-Schlüssel zum Lesen",
    warning: "Lesezugang sperren? Das Programm, in dem er steckt, bekommt danach nichts mehr. Was es schon gespeichert hat, bleibt dort. Das lässt sich nicht rückgängig machen.",
    hint: "Er erscheint nur dieses eine Mal. Trage ihn jetzt in dein Programm und in den Passwortmanager ein. Wer ihn hat, kann alle deine Daten lesen, auch das Tagebuch.",
  },
} as const;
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

/** Mit `optional` verschwindet der Abschnitt, solange es keinen aktiven Schlüssel gibt. */
export function Keys({ keys, kind, optional, children }: { keys: Key[]; kind: Kind; optional?: boolean; children?: ReactNode }) {
  const texts = kinds[kind];
  const [state, action, busy] = useActionState((state: State, form: FormData) => run(kind, state, form), {});
  const revokedNote = useRef<HTMLParagraphElement>(null);
  const fresh = keys.some(({ hash }) => hash === state.fresh?.hash) ? state.fresh : undefined;

  // Der Knopf verschwindet mit dem Schlüssel. Ohne neuen Platz ginge der Tastaturfokus verloren.
  useEffect(() => {
    if (state.revoked) revokedNote.current?.focus();
  }, [state]);

  const waitForIdle = (event: { preventDefault: () => void }) => busy && event.preventDefault();
  // Nach dem Sperren bleibt die Meldung in jedem Fall stehen, sonst ginge der Fokus verloren.
  const revoked = state.revoked && !busy && <p ref={revokedNote} role="status" tabIndex={-1} className={styles.note}>{texts.word} {short(state.revoked)} ist gesperrt.</p>;
  if (optional && keys.length === 0) return revoked || null;
  return (
    <Section title={texts.title} footnote={texts.footnote}>
      <div className={styles.stack}>
        {keys.length > 0 && (
          <List label={texts.list}>
            {keys.map(({ hash, created, used }) => (
              <Row key={hash} name={`${texts.word} ${short(hash)}`} detail={`${used ? `${used}. ` : ""}Erstellt am ${created}`} badge={{ icon: texts.icon, color: "#5856d6" }} value={
                <form action={action} onSubmit={waitForIdle}>
                  <input type="hidden" name="key" value={hash} />
                  <Submit look="danger" busy={busy} aria-label={`${texts.word} ${short(hash)} sperren`}>Sperren</Submit>
                </form>
              } />
            ))}
          </List>
        )}
        {revoked}
        {state.error && !busy && <Notice tone="bad">{state.error}</Notice>}
        {fresh && <NewKey key={fresh.hash} value={fresh.key} label={texts.field} hint={texts.hint} />}
        {keys.length > 0
          ? <form action={action} onSubmit={waitForIdle}><Submit icon="plus" busy={busy}>{texts.more}</Submit></form>
          : (
            <Card>
              <h3>{texts.empty}</h3>
              <p>{texts.about}</p>
              <form action={action} onSubmit={waitForIdle}><Actions><Submit icon="plus" busy={busy}>{texts.first}</Submit></Actions></form>
            </Card>
          )}
        {children}
      </div>
    </Section>
  );
}

/** Der Kreis dreht sich nur im gedrückten Knopf, blass sind solange alle. */
function Submit({ busy, ...rest }: ComponentProps<typeof Button> & { busy: boolean }) {
  return <Button {...rest} type="submit" pending={useFormStatus().pending} aria-disabled={busy || undefined} />;
}

function NewKey({ value, label, hint }: { value: string; label: string; hint: string }) {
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
    <Card>
      <Field label={label} hint={hint} ref={field} readOnly value={value} autoComplete="off" spellCheck={false} onFocus={(event) => event.target.select()} />
      <Actions><Button look="primary" icon="copy" onClick={copy}>Kopieren</Button></Actions>
      <p role="status" className={styles.note}>{note}</p>
    </Card>
  );
}
