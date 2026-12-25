import type { Metadata } from "next";
import { headers } from "next/headers";
import { signOut } from "../../konto/aktionen";
import styles from "../../konto/einstellungen.module.css";
import { Keys } from "../../konto/schluessel";
import { requirePerson } from "../../konto/sitzung";
import { getOverview } from "../../konto/uebersicht";
import { Button, Card, List, Notice, Page, Row, Section } from "../../ui/bausteine";

export const metadata: Metadata = { title: "Konto – Health Tracker" };

export default async function AccountPage({ searchParams }: PageProps<"/konto">) {
  const { email } = await requirePerson();
  const { keys, readKeys, transfers } = await getOverview();
  const host = (await headers()).get("host");
  const downloadFailed = (await searchParams).download === "fehler";
  return (
    <Page title="Konto">
      <div className={styles.person}><List><Row name={email} detail="Angemeldet" badge={{ icon: "person", color: "#5856d6" }} /></List></div>

      <Section title="Letzte Übertragungen">
        {transfers.length === 0 ? <Card><p>Noch keine Übertragung.</p></Card> : (
          <List label="Letzte Übertragungen">
            {transfers.map(({ id, received, accepted, rejected }) => (
              <Row key={id} name={received} value={`${accepted} ${accepted === 1 ? "Wert" : "Werte"}${rejected > 0 ? `, ${rejected} abgelehnt` : ""}`} />
            ))}
          </List>
        )}
      </Section>

      <Section title="Schlüssel für den Kurzbefehl" footnote="Gib einen Schlüssel niemandem. Lehnt die App den Kurzbefehl ab, nennt er dieselben acht Zeichen, die hier hinter „Schlüssel“ stehen.">
        <Keys kind="send" keys={keys} />
      </Section>

      <Section title="Lesezugang für andere Programme" footnote="Enthalten sind Tageswerte, Schlafphasen, Gewicht, Zielgewicht und selbst gemessene Umfänge. Fotos, Notizen und das Tagebuch bekommt kein Programm.">
        <div className={styles.stack}>
          <Keys kind="read" keys={readKeys} />
          <Card><h3>Adresse für das Programm</h3><p className={styles.address}>https://{host}/api/read</p></Card>
        </div>
      </Section>

      <div id="daten">
        <Section title="Deine Daten">
          <div className={styles.stack}>
            {downloadFailed && <Notice tone="bad">Das Herunterladen hat nicht geklappt. Versuch es später noch einmal.</Notice>}
            <List>
              <Row name="Zum Tagebuch" badge={{ icon: "book", color: "#b84f14" }} href="/tagebuch" />
              <Row name="Daten herunterladen" detail="Alles, was hier über dich gespeichert ist, als Datei" badge={{ icon: "down", color: "#1a7f44" }} href="/konto/export" standalone />
              <Row name="Alle Daten löschen" detail="Mit Rückfrage, dein Konto bleibt" badge={{ icon: "close", color: "#b3001b" }} href="/konto/loeschen" />
            </List>
          </div>
        </Section>
      </div>

      <Section title="Dieses Gerät" footnote="Andere Geräte bleiben angemeldet.">
        <form className={styles.signOut} action={signOut}><Button type="submit" look="danger">Abmelden</Button></form>
      </Section>
    </Page>
  );
}
