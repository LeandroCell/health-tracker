import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "../../../konto/konto.module.css";
import { requirePerson } from "../../../konto/sitzung";
import { getEntry, getFields } from "../../../tagebuch/daten";
import { isId } from "../../../tagebuch/eintrag";
import { DeleteEntry, EntryForm } from "../../../tagebuch/formular";

export const metadata: Metadata = { title: "Eintrag ändern – Health Tracker" };

export default async function EntryPage({ params }: PageProps<"/tagebuch/[id]">) {
  const person = await requirePerson();
  const { id } = await params;
  if (!isId(id)) notFound();
  const [entry, fields] = await Promise.all([getEntry(id), getFields()]);
  if (!entry) notFound();
  return (
    <main className={styles.page}>
      <h1>Eintrag ändern</h1>
      <p><Link href="/tagebuch">Zurück zum Tagebuch</Link></p>
      <EntryForm entry={entry} fields={fields} owner={person.id} />
      <DeleteEntry id={id} />
    </main>
  );
}
