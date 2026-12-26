"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { WhenReady } from "../tagebuch/bereit";
import { Notice, Section } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import styles from "./ernaehrung.module.css";
import { type GoalKey, type Goals, parseGoals } from "./protokoll";
import { saveGoals } from "./protokoll-aktionen";
import { NumberLine } from "./zeile";

const fields: { key: GoalKey; label: string; look: string }[] = [
  { key: "kcal", label: "Energie in kcal", look: "energy" },
  { key: "protein", label: "Eiweiß in g", look: "protein" },
  { key: "fat", label: "Fett in g", look: "fat" },
  { key: "carbohydrates", label: "Kohlenhydrate in g", look: "carbs" },
  { key: "water", label: "Wasser in ml", look: "water" },
];

/** Fünf freiwillige Tagesziele. Die App schlägt keine Werte vor. */
export function GoalsForm({ goals }: { goals: Goals }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(fields.map(({ key }) => [key, goals[key] === null ? "" : String(goals[key])])) as Record<GoalKey, string>);
  const [errors, setErrors] = useState<Partial<Record<GoalKey, string>>>({});
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);

  const save = () => {
    const checked = parseGoals(draft);
    if ("errors" in checked) return setErrors(checked.errors);
    setErrors({});
    start(async () => {
      try {
        const result = await saveGoals(draft);
        if ("errors" in result) setErrors(result.errors);
        setProblem("error" in result ? result.error : undefined);
      } catch (error) {
        unstable_rethrow(error); // Nach dem Speichern geht es zurück zur Ernährung.
        setProblem("Keine Verbindung. Deine Eingaben stehen noch hier, versuch es gleich noch einmal.");
      }
    });
  };

  return (
    <form ref={form} noValidate onSubmit={(event) => {
      event.preventDefault();
      if (!pending) save();
    }}>
      <Section title="Pro Tag">
        <WhenReady>
          <div className={styles.card}>
          {fields.map(({ key, label, look }) => (
            <NumberLine key={key} label={<><i data-look={look} />{label}</>} value={draft[key]} error={errors[key]} readOnly={pending} inputMode="numeric"
              onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} />
          ))}
          </div>
        </WhenReady>
      </Section>
      <div className={styles.submit}>
        {problem && !pending && <Notice tone="bad">{problem}</Notice>}
        <Button type="submit" look="primary" pending={pending}>Speichern</Button>
      </div>
    </form>
  );
}
