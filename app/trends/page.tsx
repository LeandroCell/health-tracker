import type { Metadata } from "next";
import { requirePerson } from "../../konto/sitzung";
import { Page, Section } from "../../ui/bausteine";
import { areas } from "../../ui/bereiche";
import { ModuleRows } from "../../ui/modul";

export const metadata: Metadata = { title: "Trends – Health Tracker" };

export default async function TrendsPage() {
  await requirePerson();
  const area = areas.find(({ href }) => href === "/trends")!;
  return (
    <Page title="Trends" intro="Wie sich deine Werte über Wochen und Jahre entwickeln.">
      <Section title="Körper"><ModuleRows area={area} slugs={["schlaf", "herz", "gewicht"]} /></Section>
      <Section title="Rückblick"><ModuleRows area={area} slugs={["archiv", "jahresrueckblick"]} /></Section>
    </Page>
  );
}
