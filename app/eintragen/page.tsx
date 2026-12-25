import type { Metadata } from "next";
import { requirePerson } from "../../konto/sitzung";
import { Page, Section, Tiles } from "../../ui/bausteine";
import { areas } from "../../ui/bereiche";
import { ModuleTiles } from "../../ui/modul";

export const metadata: Metadata = { title: "Eintragen – Health Tracker" };

export default async function AddPage() {
  await requirePerson();
  return (
    <Page title="Eintragen" intro="Alles, was die Uhr nicht messen kann. Nichts davon ist Pflicht.">
      <Section title="Was möchtest du festhalten?">
        <Tiles><ModuleTiles area={areas.find(({ href }) => href === "/eintragen")!} /></Tiles>
      </Section>
    </Page>
  );
}
