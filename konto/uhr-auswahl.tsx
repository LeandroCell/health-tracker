"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useOptimistic } from "react";
import { WhenReady } from "../tagebuch/bereit";
import { Choices } from "../ui/auswahl";
import { Card, Notice } from "../ui/bausteine";
import styles from "./einstellungen.module.css";
import { saveWatch } from "./uhr-aktion";
import { type Watch, watches } from "./uhr-namen";

const options = Object.entries(watches).map(([value, label]) => ({ value: value as Watch, label }));

/** Speichert sofort. Klappt das nicht, springt die Auswahl auf den gespeicherten Stand zurück. */
export function WatchChoice({ watch }: { watch?: Watch }) {
  const [shown, show] = useOptimistic(watch);
  const [problem, save] = useActionState(async (_: string | undefined, next: Watch) => {
    try {
      return (await saveWatch(next))?.error;
    } catch (error) {
      unstable_rethrow(error); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
      return "Keine Verbindung. Lade die Seite neu und sieh nach, ob es trotzdem geklappt hat.";
    }
  }, undefined);

  return (
    <div className={styles.stack}>
      <Card>
        <WhenReady>
          <Choices legend="Welche Uhr trägst du?" name="watch" options={options} chosen={shown} onChoose={(next) => startTransition(() => { show(next); save(next); })} />
        </WhenReady>
      </Card>
      {problem && <Notice tone="bad">{problem}</Notice>}
    </div>
  );
}
