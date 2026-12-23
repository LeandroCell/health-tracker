"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Problem, SubmitButton, fieldState } from "../konto/formulare";
import konto from "../konto/konto.module.css";
import { addField, removeField } from "./aktionen";
import { WhenReady } from "./bereit";
import { type Field } from "./eintrag";
import styles from "./tagebuch.module.css";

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
      {fields.length === 0 ? <p>Noch kein eigenes Feld.</p> : (
        <ul role="list" className={konto.list} aria-label="Eigene Felder">
          {fields.map(({ id, name, type }) => (
            <li key={id}>
              <div>
                <span>{name}</span>
                <span className={konto.detail}>{types.find(([key]) => key === type)![1]}</span>
              </div>
              <form className={konto.form} action={run} onSubmit={(event) => pending && event.preventDefault()}>
                <input type="hidden" name="remove" value={id} />
                <button className={konto.secondary} aria-disabled={pending} aria-label={`${name} entfernen`}>Entfernen</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <p ref={note} role="status" tabIndex={-1} className={konto.note}>{pending ? "" : state.note}</p>

      <h2>Neues Feld</h2>
      <form className={`${konto.form} ${styles.form}`} action={run} noValidate>
        <WhenReady>
          <div>
            <label htmlFor="name">Name</label>
            <input id="name" autoComplete="off" readOnly={pending} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} {...fieldState(error)} />
          </div>
          <div role="group" aria-labelledby="type">
            <p className={styles.name} id="type">Art</p>
            <div className={styles.scale}>
              {types.map(([type, word]) => (
                <button key={type} type="button" className={form.type === type ? konto.primary : konto.secondary} aria-pressed={form.type === type} onClick={() => !pending && setForm({ ...form, type })}>{word}</button>
              ))}
            </div>
          </div>
        </WhenReady>
        <Problem>{error}</Problem>
        <SubmitButton pending={pending}>Feld anlegen</SubmitButton>
      </form>
    </>
  );
}
