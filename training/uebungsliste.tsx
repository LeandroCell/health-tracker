"use client";

import { useMemo, useRef, useState } from "react";
import { Button, Empty, List, Row } from "../ui/bausteine";
import { Body } from "./figur";
import { type Load, type Muscle, muscleKeys, muscles } from "./muskeln";
import { PATH } from "./programme";
import styles from "./training.module.css";
import { catalog, equipment, findExercises } from "./uebungen";

/** Alle Übungen. Ein Muskel lässt sich am Körper antippen oder darunter ankreuzen. */
export function ExerciseList() {
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<Muscle[]>([]);
  const [bodyOnly, setBodyOnly] = useState(false);
  const chips = useRef<HTMLFieldSetElement>(null);
  const load = useMemo<Load>(() => Object.fromEntries(chosen.map((muscle) => [muscle, 1])), [chosen]);
  const found = findExercises(catalog, { text, muscles: chosen, bodyOnly });

  const toggle = (muscle: Muscle) => setChosen((now) => (now.includes(muscle) ? now.filter((one) => one !== muscle) : [...now, muscle]));
  const pick = (muscle: Muscle) => {
    toggle(muscle);
    const [row, chip] = [chips.current!, chips.current!.querySelector<HTMLElement>(`[data-muscle="${muscle}"]`)!];
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const reset = () => {
    setText("");
    setChosen([]);
    setBodyOnly(false);
  };

  return (
    <>
      <div className={styles.stage}>
        <div className={styles.figure}><Body load={load} onPick={pick} /></div>
        <p className={styles.hint}>{chosen.length ? chosen.map((muscle) => muscles[muscle]).join(", ") : "Tippe auf einen Muskel"}</p>
      </div>
      <fieldset className={styles.chips} ref={chips}>
        <legend className={styles.hidden}>Muskeln</legend>
        {muscleKeys.map((muscle) => (
          <label key={muscle} data-muscle={muscle}><input type="checkbox" checked={chosen.includes(muscle)} onChange={() => toggle(muscle)} />{muscles[muscle]}</label>
        ))}
      </fieldset>
      <div className={styles.filter}>
        <input type="search" aria-label="Übung suchen" placeholder="Übung suchen" autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} />
        <label className={styles.only}><input type="checkbox" checked={bodyOnly} onChange={(event) => setBodyOnly(event.target.checked)} />Ohne Geräte</label>
      </div>
      <p className={styles.found} role="status">{found.length === 1 ? "1 Übung" : `${found.length} Übungen`}</p>
      {found.length > 0
        ? <List label="Übungen">{found.map(({ key, name, equipment: tool, main }) => <Row key={key} name={name} detail={`${equipment[tool]}, ${main.map((muscle) => muscles[muscle]).join(", ")}`} href={`${PATH}/uebungen/${key}`} />)}</List>
        : <Empty icon="dumbbell" title="Nichts gefunden" action={<Button onClick={reset}>Filter zurücksetzen</Button>}>Zu dieser Auswahl gibt es keine Übung.</Empty>}
    </>
  );
}
