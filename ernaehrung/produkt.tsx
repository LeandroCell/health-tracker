"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { WhenReady } from "../tagebuch/bereit";
import { Choices } from "../ui/auswahl";
import { Field, Notice, Section } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { changeFood, createFood, deleteFood } from "./aktionen";
import { type FoodDraft, type FoodErrors, type FoodRow, emptyDraft, nutrientFields, parseFood, toDraft } from "./eigene";
import styles from "./ernaehrung.module.css";

const OFFLINE = "Keine Verbindung. Deine Eingaben stehen noch hier, versuch es gleich noch einmal.";
const units = [{ value: "g", label: "je 100 g" }, { value: "ml", label: "je 100 ml" }];

/**
 * Die gesuchte Nummer für „Selbst anlegen“. Sie steht nur im Arbeitsspeicher des Browsers,
 * denn in der Adresse verriete sie, was jemand isst, und landete in Protokollen.
 */
let handedOver: string | undefined;
export const handOver = (code: string) => {
  handedOver = code;
};

/** Neues Produkt, oder mit `food` ein vorhandenes zum Ändern. Die Kennung bleibt bis zum Erfolg gleich. */
export function FoodForm({ food }: { food?: FoodRow }) {
  const [draft, setDraft] = useState(() => (food ? toDraft(food) : { ...emptyDraft(), code: handedOver ?? "" }));
  const [errors, setErrors] = useState<FoodErrors>({});
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  // Nur einmal: Wer danach ein Produkt ohne Nummer anlegt, soll keine alte vorfinden.
  useEffect(() => {
    handedOver = undefined;
  }, []);
  // Wer unten auf „Speichern“ tippt, sieht sonst nicht, welches Feld oben nicht passt.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);

  const change = (values: Partial<FoodDraft>) => {
    if (!pending) setDraft((current) => ({ ...current, ...values }));
  };
  const field = (key: keyof FoodDraft) => ({ value: draft[key], error: errors[key], readOnly: pending, autoComplete: "off", onChange: (event: React.ChangeEvent<HTMLInputElement>) => change({ [key]: event.target.value }) });

  const save = () => {
    const checked = parseFood(draft);
    if ("errors" in checked) return setErrors(checked.errors);
    start(async () => {
      try {
        const result = await (food ? changeFood(draft) : createFood(draft));
        setErrors("errors" in result ? result.errors : "error" in result ? { id: result.error } : {});
      } catch (error) {
        unstable_rethrow(error); // Nach dem Speichern geht es weiter zur Liste. Auch das ist für Next.js ein Fehler.
        setErrors({ id: OFFLINE });
      }
    });
  };

  const problem = pending ? undefined : (errors.id ?? errors.unit);
  return (
    <form ref={form} noValidate onSubmit={(event) => {
      event.preventDefault();
      save();
    }}>
      <Section title="Produkt">
        <WhenReady>
          <Field label="Name" {...field("name")} />
          <Field label="Marke" hint="Freiwillig." {...field("brand")} />
          <Field label="Nummer unter dem Barcode" hint="Freiwillig. Bei Unverpacktem leer lassen." inputMode="numeric" {...field("code")} />
        </WhenReady>
      </Section>
      <Section title="Nährwerte">
        <WhenReady>
          <Choices legend="Angaben" name="unit" options={units} chosen={draft.unit} onChoose={(unit) => change({ unit })} />
          <p className={styles.hint}>Wie auf der Packung. Was du nicht weißt, lässt du leer.</p>
          {nutrientFields.map(({ key, label }) => <Field key={key} label={label} inputMode="decimal" {...field(key)} />)}
        </WhenReady>
      </Section>
      <div className={styles.submit}>
        {problem && <Notice tone="bad">{problem}</Notice>}
        <Button type="submit" look="primary" pending={pending}>{food ? "Änderungen speichern" : "Speichern"}</Button>
      </div>
    </form>
  );
}

export function DeleteFood({ id, name }: { id: string; name: string }) {
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const remove = () => {
    if (!window.confirm(`„${name}“ löschen? Das lässt sich nicht rückgängig machen.`)) return;
    start(async () => {
      try {
        const result = await deleteFood(id);
        setProblem("error" in result ? result.error : undefined);
      } catch (error) {
        unstable_rethrow(error); // Nach dem Löschen geht es weiter zur Liste.
        setProblem("Keine Verbindung. Sieh in der Liste nach, ob es trotzdem geklappt hat.");
      }
    });
  };
  return (
    <div className={styles.submit}>
      {problem && !pending && <Notice tone="bad">{problem}</Notice>}
      <Button look="danger" pending={pending} onClick={remove}>Produkt löschen</Button>
    </div>
  );
}
