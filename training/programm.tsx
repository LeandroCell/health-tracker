"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useToday } from "../gewohnheiten/haken";
import { ButtonLink, Actions, Card, Section } from "../ui/bausteine";
import { Choices } from "../ui/auswahl";
import { Icon } from "../ui/symbole";
import type { Workout } from "./eingabe";
import { Body } from "./figur";
import { forecast } from "./ablauf";
import { Setup, useSetup } from "./einstellungen";
import { TrainingHabit } from "./gewohnheit";
import { type Body as BodyData, burned } from "./kalorien";
import { BodySheet, useBody } from "./koerperdaten";
import { muscleSets, planLoad, topMuscles } from "./last";
import { type Muscle, muscles } from "./muskeln";
import { PATH, type Part, amountText, dayHref, daysOf, findDay, minutesOf, partsOf, programs, startHref } from "./programme";
import styles from "./training.module.css";
import { History } from "./verlauf";
import { nextSlot, rotationOf, sessionOf, weekPlan, weekdayOf, weekdays } from "./woche";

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

type Shown = { program: string; /** Angetippter Wochentag. */ weekday?: number; /** Tag des Programms aus der Adresse. */ day?: number };

/** Die fertigen Programme. Programm und Tag stehen in der Adresse, damit „Zurück“ wieder dort landet. Ohne Tag erscheint das nächste Training. */
export function ProgramView({ person, today: first, tab, workouts, habits }: { person: string; today: string; tab: BodyData | null; workouts: Workout[] | null; habits: string[] | null }) {
  const query = useSearchParams();
  const today = useToday(first);
  const setup = useSetup(person);
  const { goal, days, minutes } = setup;
  const [body, setBody] = useBody(person, tab);
  const [shown, setShown] = useState((): Shown => {
    const { program, day } = findDay(query.get("plan"), query.get("tag"));
    return { program: program.key, ...(query.has("tag") && { day }) };
  });
  const { program } = findDay(shown.program, null);
  const slots = weekPlan(days, today);
  const slot = slots.find(({ weekday }) => weekday === shown.weekday) ?? (shown.day === undefined ? nextSlot(slots, today) : slots.find(({ day }) => day === shown.day));
  const day = slot?.day ?? shown.day!;
  const { name } = daysOf(program)[day]!;
  const items = sessionOf(program, day, goal, minutes);
  const load = planLoad(items);
  const { warmup, work, finish, stretch, sets } = partsOf(items);
  const rotation = rotationOf(days);
  // Im Schnitt über mehrere Wochen, weil der Plan weiterwandern kann.
  const week = Object.entries(muscleSets(rotation.flatMap((index) => sessionOf(program, index, goal, minutes)))).map(([muscle, count]) => [muscle, (count * days.length) / rotation.length] as [Muscle, number]);
  const most = Math.max(...week.map(([, count]) => count));
  const from = `${program.key}-${day + 1}`;
  const go = (key: string, next: { weekday: number; day: number } | undefined) => {
    setShown({ program: key, ...(next ? { weekday: next.weekday } : { day }) });
    window.history.replaceState(null, "", dayHref(key, next?.day ?? day));
  };
  // Mit neuen Tagen zählt wieder das nächste Training.
  const setDays: typeof setup.setDays = (next) => {
    setShown({ program: program.key });
    window.history.replaceState(null, "", `${PATH}?plan=${program.key}`);
    setup.setDays(next);
  };

  return (
    <>
      <div className={styles.programs}>
        <Choices legend="Wo trainierst du?" name="programm" options={programs.map(({ key, name }) => ({ value: key, label: name }))} chosen={program.key} onChoose={(key) => go(key, slot)} />
        <Setup {...setup} setDays={setDays} />
      </div>

      <section className={styles.stage} aria-labelledby="tag">
        <fieldset className={styles.days} style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}>
          <legend className={styles.hidden}>Trainingstag</legend>
          {slots.map((one) => (
            <label key={one.weekday}>
              <input type="radio" name="tag" aria-label={`${weekdays[one.weekday]}, ${daysOf(program)[one.day]!.name}`} checked={one === slot} onChange={() => go(program.key, one)} />
              {weekdays[one.weekday]!.slice(0, 2)}
            </label>
          ))}
        </fieldset>
        <div className={styles.figure}><Body load={load} /></div>
        <div className={styles.stageText} aria-live="polite">
          <p>{slot ? `${weekdays[slot.weekday]}${slot.weekday === weekdayOf(today) ? ", heute" : ""}` : "Diese Woche nicht dran"}</p>
          <h2 id="tag">{name}</h2>
          <p>{work.length} Übungen, {sets} Sätze, etwa {minutesOf(items)} Minuten</p>
          {body && <p className={styles.forecast}>Etwa {Math.round(burned(forecast(items), body).total / 10) * 10} kcal</p>}
          <p>Vor allem {topMuscles(load, 3).map((muscle) => muscles[muscle]).join(", ")}</p>
        </div>
        {!body && <div className={styles.ask}><BodySheet onSave={setBody} /></div>}
        <Link className={styles.go} href={startHref(program.key, day)}>Training starten</Link>
      </section>

      <Section title="Aufwärmen"><Steps parts={warmup} from={from} /></Section>
      <Section title="Training"><Steps parts={work} from={from} numbered /></Section>
      {finish.length > 0 && <Section title="Ausdauer"><Steps parts={finish} from={from} /></Section>}
      <Section title="Dehnen"><Steps parts={stretch} from={from} /></Section>

      <History person={person} workouts={workouts} />
      {habits && <TrainingHabit names={habits} goal={days.length} />}
      <Section title="So funktioniert der Plan">
        <Card><p>{program.about}</p><p className={styles.progress}>{program.progress}</p>{goal === "lose" && <p className={styles.progress}>Kürzere Pausen und Ausdauer verbrauchen mehr Kalorien. Wie viel du abnimmst, hängt vor allem davon ab, was du isst.</p>}</Card>
      </Section>

      <Section title="Sätze pro Woche" footnote="Im Schnitt über mehrere Wochen. Hauptmuskeln zählen einen ganzen Satz, helfende einen halben. Ein allgemeiner Plan, nicht auf dich zugeschnitten.">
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
