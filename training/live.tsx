"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { localDay } from "../diagramme/zeitraum";
import { checkTraining } from "../gewohnheiten/aktionen";
import { Actions, Button, Card, Notice, Section } from "../ui/bausteine";
import { Icon } from "../ui/symbole";
import { type Session, type Step, addRest, begin, counts, doneOf, elapsed, finishSet, lengthOf, nextSet, pause, resume, skipExercise, stepsOf, stop, tick } from "./ablauf";
import { Body as BodyFigure } from "./figur";
import { useSetup } from "./einstellungen";
import { useRemembered } from "./gemerkt";
import { type Body, burned } from "./kalorien";
import type { Workout } from "./eingabe";
import { BodySheet, useBody } from "./koerperdaten";
import { planLoad } from "./last";
import { type PlanItem, dayHref, daysOf, findDay, startHref } from "./programme";
import { SetEntry } from "./satz";
import { enter, fill, isReady, isWeighted, lastSets, setText, setsOf } from "./saetze";
import { type Outbox, useOutbox } from "./senden";
import styles from "./training.module.css";
import { exerciseOf } from "./uebungen";
import { Demo } from "./vormachen";
import { parseMinutes, sessionOf } from "./woche";
import { type Goal, goals, isGoal } from "./ziel";

type Saved = { /** Kennung des gespeicherten Trainings, damit es nie doppelt ankommt. */ id: string; plan: string; day: number; goal: Goal; minutes: number | null; session: Session };
/** Länger bleibt ein angefangenes Training nicht liegen. */
const STALE = 6 * 3600_000;
const parseSaved = (value: unknown) => {
  const saved = value as Saved;
  return typeof saved?.id === "string" && isGoal(saved.goal) && typeof saved.session?.at === "number" && Array.isArray(saved.session.log) && Date.now() - saved.session.started < STALE ? { ...saved, minutes: parseMinutes(saved.minutes) } : null;
};
const clockNow = () => Date.now();
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Töne für die letzten Sekunden. Der Browser erlaubt sie erst nach einem Tipp, deshalb beginnt alles mit „Los“. */
function useSound() {
  const audio = useRef<AudioContext>(null);
  useEffect(() => () => void audio.current?.close(), []);
  const wake = () => {
    if (!audio.current && "AudioContext" in window) audio.current = new AudioContext();
    void audio.current?.resume();
  };
  const beep = useCallback((high: boolean) => {
    const context = audio.current;
    if (!context || context.state !== "running") return;
    const [tone, volume] = [context.createOscillator(), context.createGain()];
    tone.frequency.value = high ? 1046 : 660;
    volume.gain.setValueAtTime(0.25, context.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + (high ? 0.5 : 0.16));
    tone.connect(volume).connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.5);
  }, []);
  return { wake, beep };
}

/** Der Bildschirm bleibt an, solange trainiert wird. Kommt die App zurück, muss das neu erbeten werden. */
function useAwake(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const granted = await navigator.wakeLock?.request("screen");
        if (over) void granted?.release();
        else lock = granted;
      } catch {
        // Ohne Erlaubnis geht das Training trotzdem weiter.
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [active]);
}

/** Ein Training von „Los“ bis zur Auswertung. Der Stand liegt auf dem Gerät und übersteht Neuladen und Funklöcher. */
export function LiveTraining({ person, tab, workouts, plan, tag }: { person: string; tab: Body | null; workouts: Workout[] | null; plan?: string; tag?: string }) {
  const { goal, minutes, setGoal, setMinutes } = useSetup(person);
  const [body, setBody] = useBody(person, tab);
  const [saved, save] = useRemembered("laeuft", person, parseSaved);
  const outbox = useOutbox(person);
  const { wake, beep } = useSound();
  // Es gilt, was gewählt wurde. Ein angefangenes Training läuft nur weiter, wenn es genau dazu gehört.
  const { program, day } = findDay(plan, tag);
  const own = saved?.plan === program.key && saved.day === day && saved.goal === goal && saved.minutes === minutes;
  const planned = daysOf(program)[day]!;
  const items = sessionOf(program, day, goal, minutes);
  const steps = stepsOf(items);
  const session = saved && own && saved.session.at < steps.length ? saved.session : null;
  // Auch was noch auf dem Gerät wartet, zählt als letztes Mal.
  const history = [...outbox.waiting.map(({ workout }) => workout), ...(workouts ?? [])];
  const set = (next: Session, id: string) => {
    const filled = fill(next, steps, items, history);
    save({ id, plan: program.key, day, goal, minutes, session: filled });
    if (filled.phase !== "done" || !filled.log.length) return;
    outbox.put({
      id, startedAt: new Date(filled.started).toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      seconds: Math.min(Math.max(Math.round((filled.ended! - filled.started) / 1000), 1), 43_200), name: planned.name, program: program.key, goal,
      kcal: body && Math.min(burned(doneOf(filled, steps, 0), body).total, 5000), sets: setsOf(filled, steps),
    });
  };
  useAwake(!!session && session.phase !== "done" && session.paused === undefined);

  if (saved === undefined) return <div className={styles.waiting} />;
  if (!session) {
    const first = exerciseOf(steps[0]!.exercise)!;
    const open = saved && !own && saved.session.phase !== "done" ? { ...findDay(saved.plan, String(saved.day + 1)), goal: saved.goal, minutes: saved.minutes } : null;
    return (
      <>
        {open && (
          <div className={styles.open}>
            <p>„{daysOf(open.program)[open.day]!.name}“ ({open.program.name}, {goals[open.goal].name}{open.minutes ? `, ${open.minutes} Min.` : ""}) ist noch offen. Mit „Los“ beginnst du stattdessen neu.</p>
            <Link href={startHref(open.program.key, open.day)} replace onClick={() => { setGoal(open.goal); setMinutes(open.minutes); }}>Weitermachen</Link>
          </div>
        )}
        <section className={styles.stage}>
          <Demo exercise={first} />
          <div className={styles.stageText}>
            <p>{program.name}, {goals[goal].name}</p>
            <h2>{planned.name}</h2>
            <p>Es geht los mit: {first.name}</p>
          </div>
          <button type="button" className={styles.go} onClick={() => { wake(); set(begin(clockNow()), crypto.randomUUID()); }}>Los</button>
        </section>
        <p className={styles.note}>Die Uhr zählt Übungen und Pausen mit und piept in den letzten drei Sekunden. Der Bildschirm bleibt an.</p>
      </>
    );
  }
  if (session.phase === "done") return <Summary id={saved!.id} outbox={outbox} session={session} steps={steps} items={items} body={body} onBody={setBody} name={planned.name} back={dayHref(program.key, day)} onClose={() => save(null)} />;
  return <Running session={session} steps={steps} items={items} body={body} history={history} onChange={(next) => set(next, saved!.id)} wake={wake} beep={beep} />;
}

function Running({ session, steps, items, body, history, onChange, wake, beep }: { session: Session; steps: Step[]; items: PlanItem[]; body: Body | null; history: Workout[]; onChange: (next: Session) => void; wake: () => void; beep: (high: boolean) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const change = useRef(onChange);
  useEffect(() => { change.current = onChange; });
  const length = lengthOf(session, steps);
  useEffect(() => {
    if (session.paused !== undefined) return;
    let left = length === undefined ? 0 : Math.ceil(length - elapsed(session, Date.now()));
    const timer = setInterval(() => {
      const moment = Date.now();
      setNow(moment);
      const next = tick(session, steps, moment);
      if (next !== session) {
        beep(true);
        return change.current(next);
      }
      const remaining = length === undefined ? 0 : Math.ceil(length - elapsed(session, moment));
      if (remaining < left && remaining > 0 && remaining <= 3) beep(false);
      left = remaining;
    }, 200);
    return () => clearInterval(timer);
  }, [session, steps, length, beep]);

  const resting = session.phase === "rest";
  const step = steps[resting ? session.at + 1 : session.at]!;
  const exercise = exerciseOf(step.exercise)!;
  const past = elapsed(session, Math.max(now, session.since));
  const shown = length === undefined ? past : Math.ceil(Math.max(length - past, 0));
  const share = length === undefined ? 1 : Math.max(1 - past / length, 0);
  const following = steps.find(({ item }, index) => index > (resting ? session.at + 1 : session.at) && item !== step.item);
  // Nach einem Satz mit Wiederholungen fragt die Pause, was geschafft ist.
  const entry = resting ? session.log.at(-1) : undefined;
  const doneStep = entry && !steps[entry.step]!.seconds ? steps[entry.step]! : undefined;
  const last = step.seconds ? [] : lastSets(history, step.exercise);
  const lastSet = last.find(({ set }) => set === step.set) ?? last.at(-1);
  const halted = session.paused !== undefined;
  const act = (next: (moment: number) => Session) => () => {
    wake();
    const moment = Date.now();
    setNow(moment);
    onChange(next(moment));
  };
  return (
    <>
      <section className={styles.stage} aria-labelledby="jetzt">
        <div className={styles.track} role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={session.at}><span style={{ width: `${((session.at + (resting ? 1 : 0)) / steps.length) * 100}%` }} /></div>
        {entry && doneStep
          ? <SetEntry key={entry.step} title={`${exerciseOf(doneStep.exercise)!.name}, Satz ${doneStep.set}`} entry={entry} weighted={isWeighted(doneStep.exercise)} before={lastSets(history, doneStep.exercise).at(-1)?.weight} onChange={(values) => onChange(enter(session, values))} />
          : <Demo exercise={exercise} />}
        <div className={styles.stageText} aria-live="polite">
          <p>{resting ? "Gleich kommt" : step.sets > 1 ? `Satz ${step.set} von ${step.sets}` : "Jetzt"}</p>
          <h2 id="jetzt">{exercise.name}</h2>
          <p>{resting && step.sets > 1 ? `Satz ${step.set} von ${step.sets}: ` : ""}{targetText(step, items)}</p>
          {lastSet && <p className={styles.last}>Zuletzt {setText(lastSet)}{isReady(last, items[step.item]!) ? ". Zeit für etwas mehr" : ""}</p>}
        </div>
        <div className={styles.dial} data-rest={resting || undefined}>
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="90" />
            <circle cx="100" cy="100" r="90" pathLength="1" strokeDasharray={`${share} 1`} transform="rotate(-90 100 100)" />
          </svg>
          <p role="timer" aria-label={resting ? "Pause" : "Zeit"}><span>{halted ? "Angehalten" : resting ? "Pause" : length === undefined ? "Zeit" : "Noch"}</span><strong>{clock(shown)}</strong>{body && <span className={styles.burning}>{burned(doneOf(session, steps, Math.max(now, session.since)), body).total} kcal</span>}</p>
        </div>
        {halted
          ? <button type="button" className={styles.go} onClick={act((moment) => resume(session, moment))}>Weiter</button>
          : resting
            ? <button type="button" className={styles.go} onClick={act((moment) => nextSet(session, moment))}>Pause beenden</button>
            : <button type="button" className={styles.go} onClick={act((moment) => finishSet(session, steps, moment))}>{length === undefined ? "Satz geschafft" : "Früher fertig"}</button>}
        <div className={styles.minor}>
          {resting && !halted && <button type="button" onClick={() => onChange(addRest(session, 15))}>+15 Sek.</button>}
          {!halted && <button type="button" onClick={act((moment) => pause(session, moment))}><Icon name="pause" />Anhalten</button>}
          <button type="button" aria-label="Übung auslassen" onClick={act((moment) => skipExercise(resume(session, moment), steps, moment))}>Auslassen</button>
        </div>
      </section>
      {following && <p className={styles.note}>Danach: {exerciseOf(following.exercise)!.name}</p>}
      <Section title="So geht es"><Card><p>{exercise.how}</p></Card></Section>
      <Actions><Button onClick={() => window.confirm("Training beenden und auswerten?") && onChange(stop(resume(session, Date.now()), Date.now()))}>Training beenden</Button></Actions>
    </>
  );
}

/** Was in diesem Satz zu tun ist. */
function targetText({ item, exercise, side, seconds }: Step, items: PlanItem[]) {
  if (seconds) return `${side ? `${side}, ` : ""}${seconds % 60 === 0 && seconds >= 120 ? `${seconds / 60} Minuten` : `${seconds} Sekunden`}`;
  const { from, to } = items[item]!;
  return `${from}–${to} Wiederholungen${exerciseOf(exercise)!.sides ? " je Seite" : ""}`;
}

function Summary({ id, outbox, session, steps, items, body, onBody, name, back, onClose }: { id: string; outbox: Outbox; session: Session; steps: Step[]; items: PlanItem[]; body: Body | null; onBody: (body: Body) => void; name: string; back: string; onClose: () => void }) {
  const { all, done, enough } = counts(session, steps, items);
  const minutes = Math.max(Math.round((session.ended! - session.started) / 60_000), 1);
  const kcal = body && burned(doneOf(session, steps, 0), body);
  // Es glüht, was wirklich dran war.
  const load = planLoad(items.map((item, index) => ({ ...item, sets: new Set(session.log.flatMap(({ step }) => (steps[step]!.item === index ? [steps[step]!.set] : []))).size })));
  return (
    <>
      <section className={styles.stage} aria-labelledby="fertig">
        <div className={styles.figure}><BodyFigure load={load} /></div>
        <div className={styles.stageText}>
          <p>{name}</p>
          <h2 id="fertig">{enough ? "Geschafft!" : "Training beendet"}</h2>
        </div>
        {kcal && <p className={styles.kcal}><strong>{kcal.total}</strong> <span>kcal verbrannt</span></p>}
        {!kcal && <div className={styles.ask}><BodySheet onSave={onBody} /></div>}
        <dl className={styles.numbers}>
          <div><dt>Dauer</dt><dd>{minutes} Min.</dd></div>
          <div><dt>Kraftsätze</dt><dd>{done} von {all}</dd></div>
          {kcal && <div><dt>Durchs Training</dt><dd>{kcal.extra} kcal</dd></div>}
        </dl>
      </section>
      <p className={styles.note}>{kcal
        ? <>Geschätzt aus deinen Übungen, der Dauer und {body.height && body.age ? "Gewicht, Größe und Alter" : "deinem Gewicht"}, ohne Herzfrequenz. „Durchs Training“ ist der Teil über deinem Ruheumsatz.</>
        : <>Für die Kalorien fehlt noch dein Gewicht.</>}</p>
      {session.log.length > 0 && <SaveState id={id} outbox={outbox} />}
      {enough ? <HabitCheck started={session.started} /> : <Notice>Ab der Hälfte der Kraftsätze zählt es als Training und hakt deine Gewohnheit ab.</Notice>}
      <Link className={styles.finish} href={back} onClick={onClose}>Fertig</Link>
    </>
  );
}

/** Ob das Training schon beim Server ist. Bis dahin liegt es auf dem Gerät. */
function SaveState({ id, outbox: { waiting, problem, retry, drop } }: { id: string; outbox: Outbox }) {
  const [dropped, setDropped] = useState(false);
  const item = waiting.find(({ workout }) => workout.id === id);
  if (dropped) return <Notice>Training verworfen.</Notice>;
  if (!item) return <Notice tone="good">Training gespeichert.</Notice>;
  if (item.refused) return <><Notice tone="bad">{item.refused}</Notice><Actions><Button onClick={() => { setDropped(true); drop(id); }}>Verwerfen</Button></Actions></>;
  if (problem === "offline") return <Notice>Wird gespeichert, sobald du wieder Netz hast.</Notice>;
  if (problem) return <><Notice tone="bad">Noch nicht gespeichert. Das Training liegt auf diesem Gerät und wird später von selbst gesendet.</Notice><Actions><Button onClick={retry}>Noch einmal senden</Button></Actions></>;
  return <Notice>Wird gespeichert …</Notice>;
}

/** Hakt die Gewohnheit ab. Ohne Netz wartet es, bis die Verbindung zurück ist. */
function HabitCheck({ started }: { started: number }) {
  const [state, setState] = useState<{ error: string } | { names: string[] }>();
  const [attempts, retry] = useState(0);
  useEffect(() => {
    let over = false;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    checkTraining(localDay(new Date(started), zone), zone).then(
      (result) => { if (!over) setState(result); },
      () => { if (!over) setState({ error: "Keine Verbindung. Deine Gewohnheit ist noch nicht abgehakt." }); },
    );
    const again = () => retry((count) => count + 1);
    window.addEventListener("online", again);
    return () => {
      over = true;
      window.removeEventListener("online", again);
    };
  }, [started, attempts]);
  if (!state) return null;
  if ("error" in state) return <><Notice tone="bad">{state.error}</Notice><Actions><Button onClick={() => retry(attempts + 1)}>Noch einmal versuchen</Button></Actions></>;
  if (!state.names.length) return null;
  return <Notice tone="good">{state.names.map((name) => `„${name}“`).join(" und ")} für heute abgehakt.</Notice>;
}
