"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { send } from "../gewohnheiten/haken";
import { Actions, Button, Card, List, Notice, Row, Section } from "../ui/bausteine";
import { deleteWorkout } from "./aktionen";
import type { DoneSet, Workout } from "./eingabe";
import { PATH } from "./programme";
import { setText } from "./saetze";
import { useOutbox } from "./senden";
import { exerciseOf } from "./uebungen";

const FEW = 5;
/** Der Tag am Ort des Trainings, auch nach Mitternacht oder auf Reisen. */
const dayText = ({ startedAt, timeZone }: Workout) => new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "long", timeZone }).format(new Date(startedAt));
const strength = (sets: DoneSet[]) => sets.filter(({ exercise }) => !exerciseOf(exercise)?.group).length;
const facts = ({ seconds, kcal, sets }: Workout) => {
  const count = strength(sets);
  return [`${Math.max(Math.round(seconds / 60), 1)} Min.`, kcal !== null && `${kcal} kcal`, `${count} ${count === 1 ? "Satz" : "Sätze"}`].filter(Boolean).join(" · ");
};

/** Die letzten Trainings, auch solche, die noch auf dem Gerät warten. */
export function History({ person, workouts }: { person: string; workouts: Workout[] | null }) {
  const { waiting, drop } = useOutbox(person);
  const [all, setAll] = useState(false);
  const known = (workouts ?? []).filter(({ id }) => !waiting.some(({ workout }) => workout.id === id));
  const rows = [...waiting, ...known.map((workout) => ({ workout, refused: undefined }))].sort((a, b) => b.workout.startedAt.localeCompare(a.workout.startedAt));
  const refused = waiting.find((item) => item.refused);
  return (
    <Section title="Letzte Trainings">
      {!workouts && <Notice>Deine gespeicherten Trainings lassen sich gerade nicht laden. Trainieren kannst du trotzdem.</Notice>}
      {workouts && !rows.length && <Card><p>Nach deinem ersten Training stehen hier Dauer, Kalorien und jeder Satz.</p></Card>}
      {rows.length > 0 && (
        <List label="Letzte Trainings">
          {rows.slice(0, all ? undefined : FEW).map(({ workout }) => {
            const waits = waiting.some((item) => item.workout.id === workout.id);
            return <Row key={workout.id} name={workout.name} detail={`${dayText(workout)}\n${facts(workout)}`} {...(waits ? { tag: "Wartet" } : { href: `${PATH}/verlauf/${workout.id}` })} />;
          })}
        </List>
      )}
      {refused && <><Notice tone="bad">„{refused.workout.name}“ vom {dayText(refused.workout)}: {refused.refused}</Notice><Actions><Button onClick={() => drop(refused.workout.id)}>Verwerfen</Button></Actions></>}
      {!all && rows.length > FEW && <Actions><Button onClick={() => setAll(true)}>Alle anzeigen</Button></Actions>}
    </Section>
  );
}

/** Ein gespeichertes Training mit jedem Satz. */
export function WorkoutView({ workout }: { workout: Workout }) {
  const router = useRouter();
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const remove = () => {
    if (!window.confirm("Dieses Training endgültig löschen?")) return;
    start(async () => {
      const failed = await send(() => deleteWorkout(workout.id));
      setProblem(failed);
      if (!failed) router.replace(PATH);
    });
  };
  const groups = [...Map.groupBy(workout.sets, ({ exercise }) => exercise)];
  return (
    <>
      <Section title={dayText(workout)} footnote={workout.kcal === null ? undefined : "Kalorien geschätzt."}><Card><p>{facts(workout)}</p></Card></Section>
      <Section title="Sätze">
        <List label="Sätze">
          {groups.map(([key, sets]) => <Row key={key} name={exerciseOf(key)?.name ?? key} detail={sets.map((set) => `${setText(set)}${set.side ? ` ${set.side}` : ""}`).join("\n")} />)}
        </List>
      </Section>
      {problem && !pending && <Notice tone="bad">{problem}</Notice>}
      <Actions><Button look="danger" pending={pending} onClick={remove}>Training löschen</Button></Actions>
    </>
  );
}
