import type { Metadata } from "next";
import Link from "next/link";
import styles from "../../../konto/konto.module.css";
import { requirePerson } from "../../../konto/sitzung";
import { getFields } from "../../../tagebuch/daten";
import { Fields } from "../../../tagebuch/felder";

export const metadata: Metadata = { title: "Eigene Felder – Health Tracker" };

export default async function FieldsPage() {
  await requirePerson();
  const fields = await getFields();
  return (
    <main className={styles.page}>
      <h1>Eigene Felder</h1>
      <p><Link href="/tagebuch">Zurück zum Tagebuch</Link></p>
      <p>Zum Beispiel „Sauna“ oder „Bildschirmzeit in Stunden“. Sie erscheinen im Tagebuch unter Alkohol.</p>
      <Fields fields={fields.filter(({ archived }) => !archived)} />
    </main>
  );
}
