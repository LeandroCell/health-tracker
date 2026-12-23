import type { Metadata } from "next";
import { requirePerson } from "../../../konto/sitzung";
import { ExerciseTimer } from "../../../tagebuch/timer";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Atemübung – Health Tracker" };

export default async function ExercisePage() {
  const { id } = await requirePerson();
  return (
    <Page title="Atemübung" intro="Ein paar ruhige Minuten. Lass die Seite offen, dann stehen sie am Ende im Tagebuch." back={{ href: "/eintragen", name: "Eintragen" }}>
      <ExerciseTimer key={id} owner={id} />
    </Page>
  );
}
