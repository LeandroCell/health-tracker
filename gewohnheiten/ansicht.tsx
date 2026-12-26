"use client";

import { useRef, useState, useTransition } from "react";
import { Notice } from "../ui/bausteine";
import { Sheet } from "../ui/blatt";
import { Button } from "../ui/knopf";
import { Icon } from "../ui/symbole";
import { deleteHabit, saveHabit, setArchived } from "./aktionen";
import { type HabitDraft, iconOf } from "./eingabe";
import { HabitForm, confirmDelete } from "./formular";
import styles from "./gewohnheiten.module.css";
import { send, useChecks, useToday, withHue } from "./haken";
import { Milestones } from "./meilensteine";
import { type Habit, progress } from "./rechnen";
import { type Ring, ringsOf } from "./ringe";
import { Disc, Rings } from "./scheibe";
import { center, dayName, goalText, lastDays, status } from "./texte";

type Hued = Habit & { hue: number };

/** `today` ist der Tag in Berlin. Sobald der Browser übernimmt, gilt der Tag des Geräts. */
export function HabitsView({ habits, today: first }: { habits: Habit[]; today: string }) {
  const today = useToday(first);
  const { shown, check, problem } = useChecks(habits);
  const [chosen, setChosen] = useState<string>();
  const [note, setNote] = useState("");
  const noteLine = useRef<HTMLParagraphElement>(null);
  const all = withHue(shown);
  const known = all.map(({ id }) => id);
  const active = all.filter(({ archived }) => !archived);
  const ended = all.filter(({ archived }) => archived);
  const current = active.find(({ id }) => id === chosen) ?? active[0];

  // Mit der Gewohnheit verschwindet auch der Knopf, der das Blatt geöffnet hat. Ohne neuen Platz ginge der Tastaturfokus verloren.
  const leave = (text: string) => {
    setNote(text);
    noteLine.current?.focus();
  };
  const created = (id: string) => {
    setNote("");
    setChosen(id);
  };

  return (
    <div className={`${styles.view} ${styles.hue}`} data-hue={current?.hue ?? 0}>
      <div className={styles.wash} aria-hidden="true" />
      {current
        ? <Current habit={current} today={today} check={check} problem={problem} known={known} onCreated={created} onLeft={leave} />
        : <Invitation today={today} known={known} onCreated={created} />}
      <p ref={noteLine} role="status" tabIndex={-1} className={styles.note}>{note}</p>
      {active.length > 1 && (
        <div role="group" aria-label="Gewohnheit wählen" className={styles.tiles}>
          {active.map((habit) => {
            const { number, text } = center(habit.goal, progress(habit, today));
            return (
              <button key={habit.id} type="button" className={`${styles.tile} ${styles.hue}`} data-hue={habit.hue} aria-pressed={habit.id === current!.id} onClick={() => created(habit.id)}>
                <span className={styles.small}><Disc rings={ringsOf(habit, today)} /><Icon name={iconOf(habit)} /></span>
                <strong>{habit.name}</strong>
                <span>{number === undefined ? goalText(habit.goal) : `${number} ${text}`}</span>
              </button>
            );
          })}
        </div>
      )}
      {ended.length > 0 && <Ended habits={ended} onChanged={leave} />}
    </div>
  );
}

function Current({ habit, today, check, problem, known, onCreated, onLeft }: {
  habit: Hued; today: string; known: string[]; check: (id: string, day: string, done: boolean) => void; problem?: string; onCreated: (id: string) => void; onLeft: (note: string) => void;
}) {
  const { id, name, goal, days } = habit;
  const state = progress(habit, today);
  const rings = ringsOf(habit, today);
  const doneToday = days.includes(today);
  const { number, text } = center(goal, state);
  const closed = rings.filter((ring) => ring.closed).length;
  return (
    <>
      <div className={styles.stage}>
        <Rings id={id} rings={rings} label={`${name}, die letzten zwölf Wochen: ${closed} mit erreichtem Ziel`} />
        <button type="button" className={styles.center} aria-pressed={doneToday} aria-label={`${name} heute, ${number === undefined ? text : `${number} ${text}`}`} onClick={() => check(id, today, !doneToday)}>
          {number === undefined ? <Icon name={iconOf(habit)} /> : <b>{number}</b>}
          <span>{text}</span>
        </button>
        <div className={styles.edit}><Sheet key={id} round icon="pen" label={`${name} bearbeiten`} title="Gewohnheit bearbeiten"><HabitForm id={id} habit={habit} onLeft={onLeft} /></Sheet></div>
        <div className={styles.add}><NewHabit round known={known} onCreated={onCreated} /></div>
      </div>
      <h2 className={styles.name}>{name}</h2>
      <p className={styles.status} aria-live="polite">{status(goal, state, doneToday)}</p>
      {problem && <Notice tone="bad">{problem}</Notice>}
      <div role="group" aria-label="Die letzten sieben Tage" className={styles.days}>
        {lastDays(today).map((day) => {
          const { short, long } = dayName(day, today);
          const done = days.includes(day);
          return (
            <button key={day} type="button" aria-pressed={done} aria-label={`${name}, ${long}`} onClick={() => check(id, day, !done)}>
              {short}<span><Icon name="tick" /></span>
            </button>
          );
        })}
      </div>
      <Milestones progress={state} />
    </>
  );
}

const newId = () => crypto.randomUUID();

/**
 * Die Kennung bleibt gleich, bis das Anlegen geklappt hat, auch wenn das Blatt zwischendurch zugeht.
 * Taucht sie in der Liste auf, hat es geklappt, selbst wenn die Antwort verloren ging. Sonst überschriebe die nächste Gewohnheit diese.
 */
function NewHabit({ round, known, onCreated }: { round?: boolean; known: string[]; onCreated: (id: string) => void }) {
  const [id, setId] = useState(newId);
  if (known.includes(id)) setId(newId);
  return (
    <Sheet round={round} icon="plus" look="primary" label={round ? "Neue Gewohnheit" : "Eigene Gewohnheit"} title="Neue Gewohnheit">
      <HabitForm id={id} onSaved={onCreated} />
    </Sheet>
  );
}

const suggestions = [
  { name: "Training", symbol: "dumbbell", goal: 4 },
  { name: "Dehnen", symbol: "leaf", goal: 3 }, { name: "Kein Handy im Bett", symbol: "phone", goal: 7 }, { name: "Lesen", symbol: "book", goal: 5 },
] as const satisfies Omit<HabitDraft, "id">[];
const untouched = (today: string): Ring[] => ringsOf({ goal: 1, days: [] }, today).map((ring) => ({ ...ring, closed: true }));

/** Noch keine laufende Gewohnheit: Ein Tipp auf einen Vorschlag genügt. */
function Invitation({ today, known, onCreated }: { today: string; known: string[]; onCreated: (id: string) => void }) {
  const [ids] = useState(() => suggestions.map(() => crypto.randomUUID()));
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [pending, start] = useTransition();
  const add = (draft: HabitDraft) => {
    if (pending) return;
    setBusy(draft.id);
    start(async () => {
      const error = await send(() => saveHabit(draft, true));
      setProblem(error);
      if (!error) onCreated(draft.id);
    });
  };
  return (
    <>
      <div className={styles.stage}>
        <Rings id="" rings={untouched(today)} label="Zwölf leere Ringe" />
        <span className={styles.center}><Icon name="check" /></span>
      </div>
      <h2 className={styles.name}>Womit fängst du an?</h2>
      <p className={styles.status}>Jeder Haken ist ein Stück, jede Woche ein Ring.</p>
      {problem && !pending && <Notice tone="bad">{problem}</Notice>}
      <ul role="list" className={styles.suggestions}>
        {suggestions.map((suggestion, index) => (
          <li key={suggestion.name}>
            <button type="button" className={styles.hue} data-hue={index} aria-disabled={pending} onClick={() => add({ ...suggestion, id: ids[index]! })}>
              <i><Icon name={suggestion.symbol} /></i>
              <span><strong>{suggestion.name}</strong> <span>{goalText(suggestion.goal)}</span></span>
              <Icon name={pending && busy === ids[index] ? "sync" : "plus"} />
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.own}><NewHabit known={known} onCreated={onCreated} /></div>
    </>
  );
}

function Ended({ habits, onChanged }: { habits: Hued[]; onChanged: (note: string) => void }) {
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const run = (action: Parameters<typeof send>[0], note: string) => {
    if (pending) return;
    start(async () => {
      const error = await send(action);
      setProblem(error);
      if (!error) onChanged(note);
    });
  };
  return (
    <section className={styles.ended} aria-labelledby="beendet">
      <h2 id="beendet">Beendet</h2>
      <ul role="list">
        {habits.map((habit) => (
          <li key={habit.id} className={styles.hue} data-hue={habit.hue}>
            <i><Icon name={iconOf(habit)} /></i>
            <span><strong>{habit.name}</strong> <span>{habit.days.length} Haken</span></span>
            <span>
              <Button aria-label={`${habit.name} zurückholen`} onClick={() => run(() => setArchived(habit.id, false), `„${habit.name}“ läuft wieder.`)}>Zurückholen</Button>
              <Button look="plain" aria-label={`${habit.name} löschen`} onClick={() => confirmDelete(habit) && run(() => deleteHabit(habit.id), `„${habit.name}“ ist gelöscht.`)}>Löschen</Button>
            </span>
          </li>
        ))}
      </ul>
      {problem && !pending && <Notice tone="bad">{problem}</Notice>}
    </section>
  );
}
