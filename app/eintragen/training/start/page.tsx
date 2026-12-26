import type { Metadata } from "next";
import { requirePerson } from "../../../../konto/sitzung";
import { getBody, getWorkouts } from "../../../../training/daten";
import { LiveTraining } from "../../../../training/live";
import { dayHref, findDay } from "../../../../training/programme";
import { Page } from "../../../../ui/bausteine";

export const metadata: Metadata = { title: "Training läuft – Health Tracker" };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function StartPage({ searchParams }: Props) {
  const { id } = await requirePerson();
  const [query, body, workouts] = await Promise.all([searchParams, getBody(id), getWorkouts()]);
  const [plan, tag] = [query.plan, query.tag].map((value) => (typeof value === "string" ? value : undefined));
  const { program, day } = findDay(plan, tag);
  return <Page title="Los geht’s" back={{ href: dayHref(program.key, day), name: "Training" }}><LiveTraining person={id} tab={body} workouts={workouts} plan={plan} tag={tag} /></Page>;
}
