"use client";

import { useState } from "react";
import { Icon } from "../ui/symbole";
import type { Entry } from "./ablauf";
import { MAX_REPS, MAX_WEIGHT, readNumber } from "./eingabe";
import styles from "./training.module.css";

const show = (value: number | undefined) => (value === undefined ? "" : value.toLocaleString("de-DE", { useGrouping: false }));

/** Eine Zahl mit Minus und Plus. Antippen erlaubt jede andere. */
function Stepper({ label, unit, kind, value, step, onChange }: { label: string; unit: string; kind: "weight" | "reps"; value: number | undefined; step: number; onChange: (value: number | undefined) => void }) {
  const [text, setText] = useState<string>();
  const most = kind === "weight" ? MAX_WEIGHT : MAX_REPS;
  const typed = text === undefined ? undefined : readNumber(text, kind);
  const wrong = text !== undefined && (typed === undefined || (typed === null && kind === "reps"));
  const move = (by: number) => {
    setText(undefined);
    onChange(Math.min(Math.max((value ?? 0) + by, 0), most));
  };
  return (
    <div className={styles.stepper}>
      <p><span id={`${kind}-name`}>{label}</span><small id={`${kind}-hint`}>{wrong ? `0 bis ${most}` : unit}</small></p>
      <div>
        <button type="button" aria-label={`${label}: weniger`} disabled={!value} onClick={() => move(-step)}><Icon name="minus" /></button>
        <input
          inputMode={kind === "weight" ? "decimal" : "numeric"} enterKeyHint="done" autoComplete="off" aria-labelledby={`${kind}-name`} aria-invalid={wrong || undefined} aria-describedby={wrong ? `${kind}-hint` : undefined}
          placeholder="–" value={text ?? show(value)}
          onFocus={(event) => event.target.select()}
          onChange={({ target }) => {
            setText(target.value);
            const next = readNumber(target.value, kind);
            // Falsches bleibt zum Berichtigen stehen, es gilt weiter die letzte richtige Zahl.
            if (next === undefined || (next === null && kind === "reps")) return;
            onChange(next ?? undefined);
          }}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
          onBlur={() => setText(undefined)}
        />
        <button type="button" aria-label={`${label}: mehr`} onClick={() => move(step)}><Icon name="more" /></button>
      </div>
    </div>
  );
}

/** Was im letzten Satz geschafft wurde. Vorausgefüllt, deshalb reicht es, nichts zu tun. */
export function SetEntry({ title, entry, weighted, before, onChange }: { title: string; entry: Entry; weighted: boolean; before?: number; onChange: (values: { reps: number; weight?: number }) => void }) {
  const { reps = 0, weight } = entry;
  return (
    <div className={styles.entry} role="group" aria-label={`Geschafft: ${title}`}>
      <p>{title}</p>
      <div>
        {weighted && <Stepper label="Gewicht" unit="in kg" kind="weight" value={weight} step={2.5} onChange={(next) => onChange({ reps, weight: next })} />}
        <Stepper label="Wiederholungen" unit="im letzten Satz" kind="reps" value={reps} step={1} onChange={(next) => onChange({ reps: next ?? 0, weight })} />
      </div>
      {before && weight && weight > before * 2 ? <p role="status">Mehr als doppelt so viel wie zuletzt. Stimmt das?</p> : null}
    </div>
  );
}
