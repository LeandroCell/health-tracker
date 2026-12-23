import type { Metadata } from "next";
import { requirePerson } from "../../konto/sitzung";
import { Page, Section } from "../../ui/bausteine";
import { areas } from "../../ui/bereiche";
import { ModuleRows } from "../../ui/modul";

export const metadata: Metadata = { title: "Labor – Health Tracker" };

export default async function LabPage() {
  await requirePerson();
  const area = areas.find(({ href }) => href === "/labor")!;
  return (
    <Page title="Labor" intro="Eigene Fragen an die eigenen Werte.">
      <Section title="Auswerten" footnote="Die App zeigt Zusammenhänge, stellt aber keine Diagnosen und ersetzt keinen Arzt.">
        <ModuleRows area={area} slugs={["zusammenhaenge", "experimente", "coach"]} />
      </Section>
      <Section title="Unterlagen"><ModuleRows area={area} slugs={["gesundheitsakte"]} /></Section>
    </Page>
  );
}
