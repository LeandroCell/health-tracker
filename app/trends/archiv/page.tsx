import type { Metadata } from "next";
import { Import } from "../../../import/import";
import { requirePerson } from "../../../konto/sitzung";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Archiv – Health Tracker" };

export default async function ArchivePage() {
  const person = await requirePerson();
  return (
    <Page title="Archiv" intro="Deine alten Werte aus Apple Health." back={{ href: "/trends", name: "Trends" }}>
      <Import key={person.id} person={person} />
    </Page>
  );
}
