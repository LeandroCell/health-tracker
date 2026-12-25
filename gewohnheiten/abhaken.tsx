"use client";

import Link from "next/link";
import { Notice } from "../ui/bausteine";
import { Icon } from "../ui/symbole";
import { iconOf } from "./eingabe";
import styles from "./gewohnheiten.module.css";
import { useChecks, useToday, withHue } from "./haken";
import { type Habit, progress } from "./rechnen";
import { ringsOf } from "./ringe";
import { Disc } from "./scheibe";
import { center, goalText } from "./texte";

/** Die laufenden Gewohnheiten auf „Heute“: ein Tipp auf die Scheibe hakt den Tag ab. */
export function Checklist({ habits, today: first }: { habits: Habit[]; today: string }) {
  const today = useToday(first);
  const { shown, check, problem } = useChecks(habits);
  const active = withHue(shown).filter(({ archived }) => !archived);
  const done = active.filter(({ days }) => days.includes(today)).length;
  return (
    <section className={styles.today} aria-labelledby="abhaken">
      <div className={styles.todayHead}>
        <h2 id="abhaken">Heute abhaken</h2>
        <p role="status">{done === active.length ? "Alles erledigt" : `${done} von ${active.length}`}</p>
      </div>
      {problem && <Notice tone="bad">{problem}</Notice>}
      <div className={styles.tiles}>
        {active.map((habit) => {
          const checked = habit.days.includes(today);
          const { number, text } = center(habit.goal, progress(habit, today));
          const line = number === undefined ? goalText(habit.goal) : `${number} ${text}`;
          return (
            <button key={habit.id} type="button" className={`${styles.tile} ${styles.hue}`} data-hue={habit.hue} aria-pressed={checked} aria-label={`${habit.name}, ${line}`} onClick={() => check(habit.id, today, !checked)}>
              <span className={styles.small}><Disc rings={ringsOf(habit, today)} /><Icon name={checked ? "tick" : iconOf(habit)} /></span>
              <strong>{habit.name}</strong>
              <span>{line}</span>
            </button>
          );
        })}
      </div>
      <Link href="/eintragen/gewohnheiten">Ringe und Meilensteine</Link>
    </section>
  );
}
