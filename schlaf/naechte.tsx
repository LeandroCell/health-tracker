"use client";

import { useId, useState } from "react";
import { FlatMoon, Moon } from "./mond";
import type { CalendarNight } from "./rechnen";
import styles from "./schlaf.module.css";
import { Depth, type ShownPhases } from "./tiefe";

/** Alle Texte entstehen auf dem Server, damit der Browser sie nicht anders schreibt. */
export type ShownNight = Pick<CalendarNight, "day" | "share" | "state"> & { name: string; label: string; time: string; change: string; /** Fehlt, wenn es noch zu keiner Nacht Phasen gibt. */ phases?: ShownPhases };

/** Der große Mond zeigt die gewählte Nacht, darunter stehen fünf Wochen zum Antippen. */
export function Nights({ nights, latest, weekdays, hint }: { nights: ShownNight[]; latest: string; weekdays: string[]; hint: string }) {
  const id = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  // Kommt eine neue Nacht dazu, erscheint sie, solange niemand eine andere gewählt hat.
  const night = nights.find(({ day }) => day === chosen) ?? nights.find(({ day }) => day === latest)!;
  return (
    <section className={styles.night} aria-label="Deine Nächte">
      <div className={styles.now}>
        <Moon share={night.share} />
        <div key={night.day} className={styles.readout}>
          <p>{night.name}</p>
          <p className={styles.time}>{night.time}<small>Std.</small></p>
          <p>{night.change}</p>
        </div>
      </div>
      {night.phases && <Depth key={night.day} night={night.phases} />}
      <div className={styles.weeks}>
        <div className={styles.weekdays} aria-hidden="true">{weekdays.map((name) => <span key={name}>{name}</span>)}</div>
        <div className={styles.calendar} role="radiogroup" aria-label="Letzte fünf Wochen">
          {nights.map(({ day, label, share, state }) => state === "ahead" ? <span key={day} /> : (
            <label key={day} data-state={state}>
              <input type="radio" name={id} aria-label={label} checked={day === night.day} disabled={state === "missing"} onChange={() => setChosen(day)} />
              {state === "night" ? <FlatMoon share={share} /> : <i />}
            </label>
          ))}
        </div>
        <p className={styles.hint}>{hint}</p>
      </div>
    </section>
  );
}
