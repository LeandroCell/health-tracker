import type { Metadata } from "next";
import { localDay } from "../../../diagramme/zeitraum";
import { getHabits } from "../../../gewohnheiten/daten";
import { TRAINING } from "../../../gewohnheiten/eingabe";
import { requirePerson } from "../../../konto/sitzung";
import { getBody, getWorkouts } from "../../../training/daten";
import { ProgramView } from "../../../training/programm";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Training – Health Tracker" };

export default async function TrainingPage() {
  const { id } = await requirePerson();
  // Die Pläne sollen auch bei einer Störung da sein, deshalb fällt dann nur der Teil zur Gewohnheit weg.
  const [body, workouts, habits] = await Promise.all([getBody(id), getWorkouts(), getHabits().catch(() => null)]);
  const names = habits?.filter(({ symbol, archived }) => symbol === TRAINING && !archived).map(({ name }) => name) ?? null;
  return <Page title="Training" back={{ href: "/eintragen", name: "Eintragen" }}><ProgramView person={id} today={localDay(new Date(), "Europe/Berlin")} tab={body} workouts={workouts} habits={names} /></Page>;
}
