"use client";

import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { send } from "../gewohnheiten/haken";
import { WhenReady } from "../tagebuch/bereit";
import { Empty, Field, Notice } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import styles from "./ernaehrung.module.css";
import { parseShoppingName } from "./rezept";
import { addShopping, clearDone, setShoppingDone } from "./rezept-aktionen";
import type { ShoppingItem } from "./rezept-daten";
import { useAttempt } from "./tag";

const amountText = ({ amount, unit }: ShoppingItem) => (amount === null ? undefined : `${amount.toLocaleString("de-DE", { maximumFractionDigits: 1 })} ${unit}`);

function AddItem() {
  const attempt = useAttempt();
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const submit = () => {
    setDone(undefined);
    const checked = parseShoppingName(name);
    setError("error" in checked ? checked.error : undefined);
    if ("error" in checked) return field.current?.focus();
    start(async () => {
      const problem = await send(() => addShopping(attempt.idFor(checked.name), name));
      setError(problem);
      if (problem) return field.current?.focus();
      attempt.finish();
      setName("");
      setDone(`„${checked.name}“ hinzugefügt.`);
    });
  };
  return (
    <div className={styles.block}>
      <WhenReady>
        <form className={styles.form} noValidate onSubmit={(event) => {
          event.preventDefault();
          if (!pending) submit();
        }}>
          <Field ref={field} label="Was fehlt?" value={name} error={error} autoComplete="off" enterKeyHint="done" onChange={(event) => setName(event.target.value)} />
          <Button type="submit" look="primary" icon="plus" pending={pending}>Hinzufügen</Button>
        </form>
      </WhenReady>
      {done && <Notice tone="good">{done}</Notice>}
    </div>
  );
}

/** Abhaken wirkt sofort. Scheitert das Speichern, springt der Haken zurück und die Meldung sagt, warum. */
function Items({ items }: { items: ShoppingItem[] }) {
  const [shown, apply] = useOptimistic(items, (list, { id, done }: { id: string; done: boolean }) => list.map((item) => (item.id === id ? { ...item, done } : item)));
  const [busy, setBusy] = useState<string[]>([]);
  const [problem, setProblem] = useState<string>();
  const [gone, setGone] = useState<string>();
  const [clearing, startClearing] = useTransition();
  const [, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();

  const check = (id: string, done: boolean) => {
    // Während des Speicherns zählt ein zweites Tippen nicht, sonst ginge der Haken hin und her.
    if (busy.includes(id)) return;
    setProblem(undefined);
    setGone(undefined);
    setBusy((current) => [...current, id]);
    start(async () => {
      apply({ id, done });
      const failed = await send(() => setShoppingDone(id, done));
      setBusy((current) => current.filter((other) => other !== id));
      if (failed) setProblem(failed);
    });
  };
  const clear = () => {
    setProblem(undefined);
    startClearing(async () => {
      const failed = await send(() => clearDone());
      if (failed) return setProblem(failed);
      setGone("Abgehaktes entfernt.");
      // Der Knopf verschwindet, der Fokus bleibt in der Nähe.
      heading.current?.focus();
    });
  };

  // Offenes zuerst, Abgehaktes darunter, jeweils in der Reihenfolge des Anlegens.
  const sorted = [...shown.filter(({ done }) => !done), ...shown.filter(({ done }) => done)];
  return (
    <section className={styles.listed} aria-labelledby={id}>
      <h2 id={id} ref={heading} tabIndex={-1}>Auf der Liste</h2>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {gone && <Notice tone="good">{gone}</Notice>}
      {sorted.length === 0
        ? <Empty icon="clipboard" title="Die Liste ist leer">Was du hier einträgst oder bei einem Rezept auf die Liste setzt, steht dann hier.</Empty>
        : (
          <ul role="list" className={styles.shopping} aria-label="Einkaufsliste">
            {sorted.map((item) => (
              <li key={item.id}>
                <label className={styles.check} data-done={item.done || undefined}>
                  <input type="checkbox" checked={item.done} aria-describedby={item.amount === null ? undefined : `${item.id}m`}
                    onChange={(event) => check(item.id, event.target.checked)} />
                  <span className={styles.entryText}>
                    <span className={styles.entryName}>{item.name}</span>
                    {item.amount !== null && <span className={styles.entryDetail} id={`${item.id}m`}>{amountText(item)}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      {shown.some(({ done }) => done) && (
        <div><Button look="danger" pending={clearing} onClick={clear}>Abgehaktes entfernen</Button></div>
      )}
    </section>
  );
}

export function ShoppingList({ items }: { items: ShoppingItem[] }) {
  return (
    <>
      <AddItem />
      <Items items={items} />
    </>
  );
}
