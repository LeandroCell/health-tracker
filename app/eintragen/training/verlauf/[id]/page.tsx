import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePerson } from "../../../../../konto/sitzung";
import { getWorkouts } from "../../../../../training/daten";
import { PATH } from "../../../../../training/programme";
import { WorkoutView } from "../../../../../training/verlauf";
import { Notice, Page } from "../../../../../ui/bausteine";

export const metadata: Metadata = { title: "Training – Health Tracker" };

export default async function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePerson();
  const [{ id }, workouts] = await Promise.all([params, getWorkouts()]);
  const back = { href: PATH, name: "Training" };
  if (!workouts) return <Page title="Training" back={back}><Notice tone="bad">Dieses Training lässt sich gerade nicht laden.</Notice></Page>;
  const workout = workouts.find((one) => one.id === id);
  if (!workout) notFound();
  return <Page title={workout.name} back={back}><WorkoutView workout={workout} /></Page>;
}
