"use client";

import { useRef, useState, useTransition } from "react";
import { Field, Notice } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { Icon } from "../ui/symbole";
import { deleteHabit, saveHabit, setArchived } from "./aktionen";
import { type Symbol, TRAINING, iconOf, symbols } from "./eingabe";
import styles from "./gewohnheiten.module.css";
import { send } from "./haken";
import type { Habit } from "./rechnen";
import { goalText } from "./texte";

/** Die Rückfrage nennt, was verloren geht. */
export const confirmDelete = ({ name, days }: Habit) =>
  window.confirm(`„${name}“ endgültig löschen?${days.length ? ` ${days.length === 1 ? "Ein Haken geht" : `${days.length} Haken gehen`} mit verloren.` : ""}`);

/**
 * Anlegen oder, mit `habit`, ändern. Steht in einem Blatt und schließt es nach dem Speichern.
 * Die Kennung `id` kommt von außen: So legt ein zweiter Versuch nach einer verlorenen Antwort nichts doppelt an.
 */
export function HabitForm({ id: first, habit, onSaved, onLeft }: { id: string; habit?: Habit; onSaved?: (id: string) => void; onLeft?: (note: string) => void }) {
  const form = useRef<HTMLFormElement>(null);
  // Solange das Blatt offen ist, gilt ein weiterer Versuch derselben Gewohnheit.
  const [id] = useState(first);
  const [name, setName] = useState(habit?.name ?? "");
  const [symbol, setSymbol] = useState<Symbol>(habit ? iconOf(habit) : "check");
  const [goal, setGoal] = useState(habit?.goal ?? 3);
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();

  const run = (action: Parameters<typeof send>[0], then?: () => void) => {
    if (pending) return;
    start(async () => {
      const error = await send(action);
      setProblem(error);
      if (error) return;
      const dialog = form.current?.closest("dialog");
      // Beim Schließen bekommt der Knopf zum Öffnen den Fokus zurück. Erst danach darf `then` ihn woandershin legen.
      if (then && dialog?.open) dialog.addEventListener("close", then, { once: true });
      else then?.();
      dialog?.close();
    });
  };

  return (
    <form ref={form} className={styles.form} noValidate onSubmit={(event) => {
      event.preventDefault();
      run(() => saveHabit({ id, name, symbol, goal }, !habit), () => onSaved?.(id));
    }}>
      <Field label="Name" value={name} readOnly={pending} autoComplete="off" enterKeyHint="done" placeholder="Zum Beispiel Dehnen" onChange={(event) => setName(event.target.value)} />
      <fieldset>
        <legend>Tage pro Woche</legend>
        <div className={styles.goals}>
          {[1, 2, 3, 4, 5, 6, 7].map((value) => (
            <label key={value}><input type="radio" name="goal" checked={goal === value} onChange={() => setGoal(value)} aria-label={goalText(value)} />{value}</label>
          ))}
        </div>
        <p>{goalText(goal)}{habit && goal !== habit.goal && ". Das gilt auch für vergangene Wochen, deine Serie kann sich dadurch ändern."}</p>
      </fieldset>
      <fieldset>
        <legend>Symbol</legend>
        <div className={styles.symbols}>
          {(Object.keys(symbols) as Symbol[]).map((key) => (
            <label key={key}><input type="radio" name="symbol" checked={symbol === key} onChange={() => setSymbol(key)} aria-label={symbols[key]} /><Icon name={key} /></label>
          ))}
        </div>
        {symbol === TRAINING && <p className={styles.auto}>Mit der Hantel hakt sich die Gewohnheit selbst ab, sobald du in der App trainierst.</p>}
      </fieldset>
      {problem && !pending && <Notice tone="bad">{problem}</Notice>}
      <Button type="submit" look="primary" pending={pending}>{habit ? "Speichern" : "Anlegen"}</Button>
      {habit && (
        <div className={styles.leave}>
          <Button aria-describedby="beenden" onClick={() => run(() => setArchived(id, true), () => onLeft?.(`„${habit.name}“ ist beendet.`))}>Beenden</Button>
          <Button look="danger" onClick={() => confirmDelete(habit) && run(() => deleteHabit(id), () => onLeft?.(`„${habit.name}“ ist gelöscht.`))}>Löschen</Button>
          <p id="beenden">Beenden blendet die Gewohnheit aus. Alle Haken bleiben, und du kannst sie zurückholen.</p>
        </div>
      )}
    </form>
  );
}
