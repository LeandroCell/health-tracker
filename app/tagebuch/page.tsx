import type { Metadata } from "next";
import Link from "next/link";
import styles from "../../konto/konto.module.css";
import { requirePerson } from "../../konto/sitzung";
import { getEntries, getFields } from "../../tagebuch/daten";
import { EntryForm } from "../../tagebuch/formular";
import { EntryList } from "../../tagebuch/liste";

export const metadata: Metadata = { title: "Tagebuch – Health Tracker" };

const STEP = 20;
/** Mehr Zeilen liefert die Data API nicht auf einmal. Eine kommt dazu, um zu sehen, ob es noch ältere gibt. */
const MOST = 980;

export default async function DiaryPage({ searchParams }: PageProps<"/tagebuch">) {
  await requirePerson();
  const wanted = Number((await searchParams).anzahl);
  const count = Number.isInteger(wanted) && wanted > STEP ? Math.min(wanted, MOST) : STEP;
  const [fields, entries] = await Promise.all([getFields(), getEntries(count + 1)]);
  return (
    <main className={styles.page}>
      <h1>Tagebuch</h1>
      <p>Trag ein, was du magst. Nichts ist Pflicht.</p>
      <EntryForm fields={fields} />

      <h2>Letzte Einträge</h2>
      <EntryList entries={entries.slice(0, count)} fields={fields} />
      <div className={styles.links}>
        {entries.length > count && count < MOST && <Link className={styles.secondary} href={`/tagebuch?anzahl=${count + STEP}`} scroll={false}>Ältere anzeigen</Link>}
        <Link className={styles.secondary} href="/tagebuch/felder">Eigene Felder</Link>
        <Link className={styles.secondary} href="/konto">Zum Konto</Link>
      </div>
    </main>
  );
}
