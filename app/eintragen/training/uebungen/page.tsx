import type { Metadata } from "next";
import { requirePerson } from "../../../../konto/sitzung";
import { ExerciseList } from "../../../../training/uebungsliste";
import { Page } from "../../../../ui/bausteine";

export const metadata: Metadata = { title: "Übungen – Health Tracker" };

export default async function ExercisesPage() {
  await requirePerson();
  return <Page title="Übungen" back={{ href: "/eintragen/training", name: "Training" }}><ExerciseList /></Page>;
}
