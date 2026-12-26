import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePerson } from "../../../konto/sitzung";
import { getEntry, getFields } from "../../../tagebuch/daten";
import { isId } from "../../../tagebuch/eintrag";
import { DeleteEntry, EntryForm } from "../../../tagebuch/formular";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Eintrag ändern – Health Tracker" };

export default async function EntryPage({ params }: PageProps<"/tagebuch/[id]">) {
  const person = await requirePerson();
  const { id } = await params;
  if (!isId(id)) notFound();
  const [entry, fields] = await Promise.all([getEntry(id), getFields()]);
  if (!entry) notFound();
  return (
    <Page title="Eintrag ändern" back={{ href: "/tagebuch", name: "Tagebuch" }}>
      <EntryForm entry={entry} fields={fields} owner={person.id} />
      <DeleteEntry id={id} />
    </Page>
  );
}
