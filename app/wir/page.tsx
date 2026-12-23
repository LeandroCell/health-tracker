import type { Metadata } from "next";
import { requirePerson } from "../../konto/sitzung";
import { Page, Section } from "../../ui/bausteine";
import { areas } from "../../ui/bereiche";
import { ModuleRows } from "../../ui/modul";
import { SharedCircles } from "../../ui/zwei-kreise";

export const metadata: Metadata = { title: "Wir – Health Tracker" };

export default async function UsPage() {
  await requirePerson();
  return (
    <Page title="Wir" intro="Zwei Personen, getrennte Daten.">
      <SharedCircles />
      <Section title="Zu zweit"><ModuleRows area={areas.find(({ href }) => href === "/wir")!} /></Section>
    </Page>
  );
}
