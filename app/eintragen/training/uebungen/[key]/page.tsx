import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePerson } from "../../../../../konto/sitzung";
import { Body } from "../../../../../training/figur";
import { exerciseLoad } from "../../../../../training/last";
import { type Muscle, muscles } from "../../../../../training/muskeln";
import { PATH, dayHref, findDay, placesOf } from "../../../../../training/programme";
import styles from "../../../../../training/training.module.css";
import { equipment, exerciseOf } from "../../../../../training/uebungen";
import { Demo } from "../../../../../training/vormachen";
import { Card, List, Page, Row, Section } from "../../../../../ui/bausteine";

type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ von?: string | string[] }> };
const names = (list: Muscle[]) => list.map((muscle) => muscles[muscle]).join(", ");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${exerciseOf((await params).key)?.name ?? "Nicht gefunden"} – Health Tracker` };
}

export default async function ExercisePage({ params, searchParams }: Props) {
  await requirePerson();
  const exercise = exerciseOf((await params).key);
  if (!exercise) notFound();
  const { von } = await searchParams;
  const [plan, tag] = typeof von === "string" ? von.split("-") : [];
  const start = findDay(plan, tag);
  const back = plan ? { href: dayHref(start.program.key, start.day), name: "Training" } : { href: `${PATH}/uebungen`, name: "Übungen" };
  const [easier, harder] = [exercise.easier, exercise.harder].map((key) => key && exerciseOf(key));
  const places = placesOf(exercise.key);
  return (
    <Page title={exercise.name} intro={equipment[exercise.equipment]} back={back}>
      <div className={styles.stage}><Demo exercise={exercise} /></div>
      <Section title="So geht es"><Card><p>{exercise.how}</p></Card></Section>
      <Section title="Muskeln">
        <div className={styles.stage}><div className={styles.figure}><Body load={exerciseLoad(exercise)} /></div></div>
        <div className={styles.under}>
        <List>
          <Row name="Hauptsächlich" value={names(exercise.main)} />
          {exercise.support.length > 0 && <Row name="Hilft mit" value={names(exercise.support)} />}
        </List>
        </div>
      </Section>
      {(easier || harder) && (
        <Section title="Varianten">
          <List>
            {easier && <Row name={easier.name} detail="Leichter" href={`${PATH}/uebungen/${easier.key}`} />}
            {harder && <Row name={harder.name} detail="Schwerer" href={`${PATH}/uebungen/${harder.key}`} />}
          </List>
        </Section>
      )}
      {places.length > 0 && (
        <Section title="In deinen Plänen">
          <List>{places.map(({ program, day, name, weekday }) => <Row key={program.key + day} name={`${program.name}, ${name}`} detail={weekday} href={dayHref(program.key, day)} />)}</List>
        </Section>
      )}
    </Page>
  );
}
