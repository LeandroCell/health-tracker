import type { Metadata } from "next";
import { requirePerson } from "../../../konto/sitzung";
import { ProgramView } from "../../../training/programm";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Training – Health Tracker" };

export default async function TrainingPage() {
  await requirePerson();
  return <Page title="Training" back={{ href: "/eintragen", name: "Eintragen" }}><ProgramView /></Page>;
}
