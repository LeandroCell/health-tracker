"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";
import { ButtonLink, Actions, Card, Section } from "../ui/bausteine";
import { Choices } from "../ui/auswahl";
import { Icon } from "../ui/symbole";
import { Body } from "./figur";
import { useRemembered } from "./gemerkt";
import { muscleSets, planLoad, topMuscles } from "./last";
import { type Muscle, muscles } from "./muskeln";
import { PATH, type Part, amountText, dayHref, findDay, minutesOf, partsOf, programs, startHref } from "./programme";
import styles from "./training.module.css";
import { type Goal, goals, parseGoal, withGoal } from "./ziel";

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });

function Steps({ parts, from, numbered }: { parts: Part[]; from: string; numbered?: boolean }) {
  return (
    <ol role="list" className={styles.steps}>
      {parts.map(({ item, exercise }, index) => (
        <li key={exercise.key}>
          <Link href={`${PATH}/uebungen/${exercise.key}?von=${from}`}>
            {numbered && <span className={styles.number} aria-hidden="true">{index + 1}</span>}
            <span className={styles.stepText}>
              <span className={styles.stepName}>{exercise.name}</span>
              <span className={styles.stepAmount}>{amountText(item, exercise)}</span>
            </span>
            <Icon name="next" className={styles.next} />
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Die fertigen Programme. Programm und Tag stehen in der Adresse, damit „Zurück“ wieder dort landet. */
export function ProgramView({ person, habit }: { person: string; habit: ReactNode }) {
  const query = useSearchParams();
  const [{ program, day }, setShown] = useState(() => findDay(query.get("plan"), query.get("tag")));
  const [remembered, setGoal] = useRemembered("ziel", person, parseGoal);
  const goal = remembered ?? "build";
  const { name, weekday, items: planned } = program.days[day]!;
  const items = withGoal(planned, goal, program.key);
  const load = planLoad(items);
  const { warmup, work, finish, stretch, sets } = partsOf(items);
  const week = Object.entries(muscleSets(program.days.flatMap((one) => one.items))) as [Muscle, number][];
  const most = Math.max(...week.map(([, count]) => count));
  const from = `${program.key}-${day + 1}`;
  const go = (key: string, index: number) => {
    setShown(findDay(key, String(index + 1)));
    window.history.replaceState(null, "", dayHref(key, index));
  };

  return (
    <>
      <div className={styles.programs}>
        <Choices legend="Wo trainierst du?" name="programm" options={programs.map(({ key, name }) => ({ value: key, label: name }))} chosen={program.key} onChoose={(key) => go(key, day)} />
        <Choices legend="Dein Ziel" name="ziel" options={(Object.keys(goals) as Goal[]).map((key) => ({ value: key, label: goals[key].name }))} chosen={goal} onChoose={setGoal} />
        <p>{goals[goal].about}</p>
      </div>

      <section className={styles.stage} aria-labelledby="tag">
        <fieldset className={styles.days}>
          <legend className={styles.hidden}>Trainingstag</legend>
          {program.days.map((one, index) => (
            <label key={one.weekday}>
              <input type="radio" name="tag" aria-label={`${one.weekday}, ${one.name}`} checked={index === day} onChange={() => go(program.key, index)} />
              {one.weekday.slice(0, 2)}
            </label>
          ))}
        </fieldset>
        <div className={styles.figure}><Body load={load} /></div>
        <div className={styles.stageText} aria-live="polite">
          <p>{weekday}</p>
          <h2 id="tag">{name}</h2>
          <p>{work.length} Übungen, {sets} Sätze, etwa {minutesOf(items)} Minuten</p>
          <p>Vor allem {topMuscles(load, 3).map((muscle) => muscles[muscle]).join(", ")}</p>
        </div>
        <Link className={styles.go} href={startHref(program.key, day)}>Training starten</Link>
      </section>

      <Section title="Aufwärmen"><Steps parts={warmup} from={from} /></Section>
      <Section title="Training"><Steps parts={work} from={from} numbered /></Section>
      {finish.length > 0 && <Section title="Ausdauer"><Steps parts={finish} from={from} /></Section>}
      <Section title="Dehnen"><Steps parts={stretch} from={from} /></Section>

      {habit}
      <Section title="So funktioniert der Plan">
        <Card><p>{program.about}</p><p className={styles.progress}>{program.progress}</p>{goal === "lose" && <p className={styles.progress}>Kürzere Pausen und Ausdauer verbrauchen mehr Kalorien. Wie viel du abnimmst, hängt vor allem davon ab, was du isst.</p>}</Card>
      </Section>

      <Section title="Sätze pro Woche" footnote="Hauptmuskeln zählen einen ganzen Satz, helfende einen halben. Ein allgemeiner Plan, nicht auf dich zugeschnitten.">
        <ul role="list" className={styles.week}>
          {week.sort((a, b) => b[1] - a[1]).map(([muscle, count]) => (
            <li key={muscle}>
              <span>{muscles[muscle]}</span>
              <span className={styles.count}>{number.format(count)}</span>
              <span className={styles.bar} aria-hidden="true"><span style={{ width: `${(count / most) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
      </Section>
      <Actions><ButtonLink icon="dumbbell" href={`${PATH}/uebungen`}>Alle Übungen</ButtonLink></Actions>
    </>
  );
}
