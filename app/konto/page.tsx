import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { SignOutForm } from "../../konto/formulare";
import styles from "../../konto/konto.module.css";
import { Keys } from "../../konto/schluessel";
import { requirePerson } from "../../konto/sitzung";
import { getOverview } from "../../konto/uebersicht";

export const metadata: Metadata = { title: "Konto – Health Tracker" };

export default async function AccountPage({ searchParams }: PageProps<"/konto">) {
  const { email } = await requirePerson();
  const { keys, readKeys, transfers } = await getOverview();
  const host = (await headers()).get("host");
  const downloadFailed = (await searchParams).download === "fehler";
  return (
    <main className={styles.page}>
      <h1>Konto</h1>
      <p>Angemeldet als {email}</p>

      <div className={styles.links}>
        <Link className={styles.secondary} href="/tagebuch">Zum Tagebuch</Link>
      </div>

      <h2>Letzte Übertragungen</h2>
      {transfers.length === 0 ? <p>Noch keine Übertragung.</p> : (
        <ul role="list" className={styles.list} aria-label="Letzte Übertragungen">
          {transfers.map(({ id, received, accepted, rejected }) => (
            <li key={id}>
              <div>
                <span>{received}</span>
                <span className={styles.detail}>{accepted} {accepted === 1 ? "Wert" : "Werte"}{rejected > 0 && `, ${rejected} abgelehnt`}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2>Schlüssel für den Kurzbefehl</h2>
      <p>Mit einem Schlüssel sendet der Kurzbefehl Werte in dein Konto. Gib ihn niemandem.</p>
      <Keys kind="send" keys={keys} />

      <h2>Lesezugang für andere Programme</h2>
      <p>Mit einem API-Schlüssel liest ein eigenes Programm, etwa ein Dashboard, deine Tageswerte, Schlafphasen, dein Gewicht, dein Zielgewicht und selbst gemessene Umfänge. Ändern kann es nichts. Fotos, Notizen und das Tagebuch bekommt es nicht.</p>
      <p>Adresse: <code>https://{host}/api/read</code></p>
      <Keys kind="read" keys={readKeys} />

      <h2 id="daten">Deine Daten</h2>
      {downloadFailed && <p className={styles.problem} role="alert">Das Herunterladen hat nicht geklappt. Versuch es später noch einmal.</p>}
      <p>Alles, was hier über dich gespeichert ist, als Datei. Oder du löschst es.</p>
      <div className={styles.links}>
        <a className={styles.secondary} href="/konto/export">Daten herunterladen</a>
        <Link className={styles.secondary} href="/konto/loeschen">Alle Daten löschen</Link>
      </div>

      <h2>Dieses Gerät</h2>
      <p>Andere Geräte bleiben angemeldet.</p>
      <SignOutForm />
    </main>
  );
}
