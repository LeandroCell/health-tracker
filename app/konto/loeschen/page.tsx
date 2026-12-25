import type { Metadata } from "next";
import Link from "next/link";
import { DeleteForm } from "../../../konto/daten-loeschen";
import styles from "../../../konto/konto.module.css";
import { requirePerson } from "../../../konto/sitzung";

export const metadata: Metadata = { title: "Daten löschen – Health Tracker" };

export default async function DeletePage() {
  const { email } = await requirePerson();
  return (
    <main className={styles.page}>
      <h1>Daten löschen</h1>
      <p>Das löscht alles, was hier zum Konto {email} gespeichert ist:</p>
      <ul className={styles.points}>
        <li>alle Messwerte und Schlafphasen</li>
        <li>alle Einträge im Tagebuch und eigene Felder</li>
        <li>alle Gewichtsmessungen, Umfänge und Fotos</li>
        <li>alle Übertragungen</li>
        <li>alle Schlüssel und Lesezugänge, der Kurzbefehl kann also nichts mehr senden und kein Programm mehr lesen</li>
      </ul>
      <p>Es lässt sich nicht rückgängig machen. <a href="/konto/export">Lade deine Daten vorher herunter</a>, wenn du sie behalten willst.</p>
      <p>Dein Konto bleibt bestehen, ebenso die Werte in Apple Health und Garmin Connect. Auch die Sicherungen auf Leandros PC bleiben, bis sie dort gelöscht werden, und Kopien in Programmen, denen du einen Lesezugang gegeben hast.</p>
      <DeleteForm />
      <p className={styles.note}><Link href="/konto">Zurück zum Konto</Link></p>
    </main>
  );
}
