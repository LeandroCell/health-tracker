"use client";

import { type PointerEvent, useRef, useState } from "react";
import type { Phase } from "./phasen";
import styles from "./schlaf.module.css";

/** Alle Texte entstehen auf dem Server. `from` und `to` sind Anteile der Nacht in Prozent. */
export type ShownPhases = {
  text: string;
  asleep: string;
  awake: string;
  steps: { phase: Phase; from: number; to: number; text: string }[];
  parts: { phase: Phase; name: string; time: string }[];
  besides?: string;
};

/** Die Nacht als Tauchgang: An der Oberfläche ist man wach, je tiefer der Schlaf, desto weiter reicht die Säule hinab. */
export function Depth({ night }: { night: ShownPhases }) {
  const { steps } = night;
  const [chosen, setChosen] = useState<number | null>(null);
  const before = useRef<number | null>(null);
  const step = chosen === null ? null : steps[chosen]!;

  const indexAt = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const place = ((event.clientX - left) / width) * 100;
    return Math.max(0, steps.findLastIndex(({ from }) => from <= place));
  };
  // Wie in den Diagrammen: Mit dem Finger tippen oder ziehen, noch einmal tippen hebt auf. Mit der Maus reicht Zeigen.
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    before.current = chosen;
    setChosen(indexAt(event));
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" || event.buttons) setChosen(indexAt(event));
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse" && indexAt(event) === before.current) setChosen(null);
  };

  return (
    <div className={styles.sea}>
      <p className={styles.seaText}>{step ? step.text : night.text}</p>
      <div
        className={styles.water} data-testid="tiefe" data-chosen={step ? "" : undefined} data-empty={steps.length ? undefined : ""}
        {...(steps.length && {
          onPointerDown, onPointerMove, onPointerUp,
          onPointerCancel: () => setChosen(before.current),
          onPointerLeave: (event: PointerEvent) => event.pointerType === "mouse" && setChosen(null),
        })}
      >
        <div className={styles.steps}>
          {steps.map(({ phase, from, to }, index) => (
            <i key={from} data-phase={phase} data-chosen={index === chosen ? "" : undefined} style={{ left: `${from}%`, width: `${to - from}%` }} />
          ))}
        </div>
        {/* Für Tastatur und Vorlesehilfen. Finger und Maus bedient die Fläche selbst. */}
        {steps.length > 0 && (
          <input
            type="range" min={0} max={steps.length - 1} step={1} value={chosen ?? 0} aria-label="Verlauf der Nacht" aria-valuetext={step ? step.text : night.text}
            onChange={(event) => setChosen(Number(event.target.value))}
            onKeyDown={(event) => event.key === "Escape" && setChosen(null)}
          />
        )}
      </div>
      <div className={styles.shore} aria-hidden="true"><span>{night.asleep}</span><span>{night.awake}</span></div>
      <dl className={styles.phases}>
        {night.parts.map(({ phase, name, time }) => <div key={phase} data-phase={phase}><dt>{name}</dt><dd>{time}</dd></div>)}
      </dl>
      {night.besides && <p className={styles.hint}>{night.besides}</p>}
    </div>
  );
}
