"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { startTransition, useActionState, useOptimistic } from "react";
import { WhenReady } from "../tagebuch/bereit";
import { List, Notice, SwitchRow } from "../ui/bausteine";
import styles from "../konto/einstellungen.module.css";
import { setShare } from "./aktionen";
import { type Shareable, shareable } from "./messwerte";

type Change = { metric: Shareable; on: boolean };

/** Speichert sofort. Klappt das nicht, springt der Schalter auf den gespeicherten Stand zurück. */
export function ShareSwitches({ shares }: { shares: Shareable[] }) {
  const router = useRouter();
  const [shown, show] = useOptimistic(shares, (current, { metric, on }: Change) => (on ? [...current, metric] : current.filter((other) => other !== metric)));
  const [problem, save] = useActionState(async (_: string | undefined, { metric, on }: Change) => {
    try {
      return (await setShare(metric, on))?.error;
    } catch (error) {
      unstable_rethrow(error); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
      // Vielleicht ging nur die Antwort verloren. Ohne Internet führte das Neuladen auf eine leere Seite.
      if (navigator.onLine) router.refresh();
      return "Keine Verbindung. Lade die Seite neu und sieh nach, was freigegeben ist.";
    }
  }, undefined);

  return (
    <div className={styles.stack}>
      <WhenReady>
        <List label="Freigaben">
          {(Object.keys(shareable) as Shareable[]).map((metric) => (
            <SwitchRow key={metric} name={shareable[metric]} checked={shown.includes(metric)}
              onChange={({ target: { checked: on } }) => startTransition(() => { show({ metric, on }); save({ metric, on }); })} />
          ))}
        </List>
      </WhenReady>
      {problem && <Notice tone="bad">{problem}</Notice>}
    </div>
  );
}
