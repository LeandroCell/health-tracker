import type { Metadata } from "next";
import Link from "next/link";
import styles from "../../konto/konto.module.css";
import { requirePerson } from "../../konto/sitzung";
import { PAGE, getEntries, getFields } from "../../tagebuch/daten";
import { EntryForm } from "../../tagebuch/formular";
import { EntryList, EntryPages } from "../../tagebuch/liste";

export const metadata: Metadata = { title: "Tagebuch – Health Tracker" };

export default async function DiaryPage({ searchParams }: PageProps<"/tagebuch">) {
  const { id } = await requirePerson();
  const wanted = Number((await searchParams).seite);
  const page = Number.isInteger(wanted) && wanted > 1 && wanted < 10_000 ? wanted : 1;
  const [fields, entries] = await Promise.all([getFields(), getEntries(page)]);
  return (
    <main className={styles.page}>
      <h1>Tagebuch</h1>
      <p>Trag ein, was du magst. Nichts ist Pflicht.</p>
      <EntryForm fields={fields} owner={id} />

      <h2 id="eintraege">Letzte Einträge</h2>
      <EntryList entries={entries.slice(0, PAGE)} fields={fields} />
      <EntryPages page={page} more={entries.length > PAGE} />
      <div className={styles.links}>
        <Link className={styles.secondary} href="/tagebuch/felder">Eigene Felder</Link>
        <Link className={styles.secondary} href="/konto">Zum Konto</Link>
      </div>
    </main>
  );
}
