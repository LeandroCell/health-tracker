import type { Metadata } from "next";
import { Suspense } from "react";
import { getHabits } from "../../../gewohnheiten/daten";
import { TRAINING } from "../../../gewohnheiten/eingabe";
import { requirePerson } from "../../../konto/sitzung";
import { TrainingHabit } from "../../../training/gewohnheit";
import { ProgramView } from "../../../training/programm";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Training – Health Tracker" };

/** Die Pläne sollen auch bei einer Störung da sein, deshalb fällt dann nur dieser Teil weg. */
async function Habit() {
  const habits = await getHabits().catch(() => null);
  return habits && <TrainingHabit names={habits.filter(({ symbol, archived }) => symbol === TRAINING && !archived).map(({ name }) => name)} />;
}

export default async function TrainingPage() {
  const { id } = await requirePerson();
  return <Page title="Training" back={{ href: "/eintragen", name: "Eintragen" }}><ProgramView person={id} habit={<Suspense><Habit /></Suspense>} /></Page>;
}
