"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { fieldState } from "../konto/formulare";
import { Section } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { addField, removeField } from "./aktionen";
import { WhenReady } from "./bereit";
import { type Field } from "./eintrag";
import styles from "./seite.module.css";

type State = { error?: string; note?: string; removed?: boolean };
const OFFLINE = "Keine Verbindung. Versuch es gleich noch einmal. Hilft das nicht, lade die Seite neu.";
const types = [["number", "Zahl"], ["boolean", "Ja oder Nein"]] as const;
const empty = () => ({ id: crypto.randomUUID(), name: "", type: "number" as Field["type"] });

/** Fängt nur auf, was unterwegs schiefgeht. Weiterleitungen zur Anmeldung laufen weiter. */
async function attempt(action: () => Promise<{ error: string } | { done: true }>, note: string): Promise<State> {
  try {
    const result = await action();
    return "error" in result ? result : { note };
  } catch (error) {
    unstable_rethrow(error);
    return { error: OFFLINE };
  }
}

export function Fields({ fields }: { fields: Field[] }) {
  const [form, setForm] = useState(empty);
  const [state, run, pending] = useActionState(async (before: State, data: FormData): Promise<State> => {
    const removed = fields.find(({ id }) => id === data.get("remove"));
    if (removed) {
      if (!window.confirm(`„${removed.name}“ entfernen? Alte Einträge behalten den Wert.`)) return before;
      return { ...(await attempt(() => removeField(removed.id), `„${removed.name}“ ist entfernt.`)), removed: true };
    }
    const result = await attempt(() => addField(form), `„${form.name.trim()}“ ist angelegt.`);
    if (!result.error) setForm(empty());
    // Nur wenn offen ist, ob es geklappt hat, bleibt die Kennung gleich.
    else if (result.error !== OFFLINE) setForm((current) => ({ ...current, id: crypto.randomUUID() }));
    return result;
  }, {});
  const error = pending ? undefined : state.error;
  const note = useRef<HTMLParagraphElement>(null);

  // Der Knopf verschwindet mit dem Feld. Ohne neuen Platz ginge der Tastaturfokus verloren.
  useEffect(() => {
    if (state.removed && state.note) note.current?.focus();
  }, [state]);

  return (
    <>
      <Section title="Deine Felder">
        {fields.length === 0 ? <p className={styles.none}>Noch kein eigenes Feld.</p> : (
          <ul role="list" className={styles.fieldList} aria-label="Eigene Felder">
            {fields.map(({ id, name, type }) => (
              <li key={id}>
                <p>{name}<span>{types.find(([key]) => key === type)![1]}</span></p>
                <form action={run} onSubmit={(event) => pending && event.preventDefault()}>
                  <input type="hidden" name="remove" value={id} />
                  <Button type="submit" look="plain" pending={pending} aria-label={`${name} entfernen`}>Entfernen</Button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <p ref={note} role="status" tabIndex={-1} className={styles.saved}>{pending ? "" : state.note}</p>
      </Section>

      <Section title="Neues Feld">
        <form className={styles.form} action={run} noValidate>
          <WhenReady>
            <div className={styles.card}>
              <div className={styles.line}>
                <label htmlFor="name">Name</label>
                <div className={styles.wide}><input id="name" autoComplete="off" placeholder="Sauna" readOnly={pending} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} {...fieldState(error)} /></div>
              </div>
              <div className={styles.line} role="group" aria-labelledby="type">
                <p id="type">Art</p>
                <div className={styles.either}>
                  {types.map(([type, word]) => (
                    <button key={type} type="button" aria-pressed={form.type === type} onClick={() => !pending && setForm({ ...form, type })}>{word}</button>
                  ))}
                </div>
              </div>
            </div>
          </WhenReady>
          {error && <p id="problem" role="alert" className={styles.problem}>{error}</p>}
          <Button type="submit" look="primary" pending={pending}>Feld anlegen</Button>
        </form>
      </Section>
    </>
  );
}
