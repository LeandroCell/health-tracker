import type { Metadata } from "next";
import { headers } from "next/headers";
import styles from "../../konto/einstellungen.module.css";
import { Keys } from "../../konto/schluessel";
import { requirePerson } from "../../konto/sitzung";
import { getOverview } from "../../konto/uebersicht";
import { getWatch } from "../../konto/uhr";
import { WatchChoice } from "../../konto/uhr-auswahl";
import { SignOut } from "../../mitteilungen/abmelden";
import { getPublicKey, getReminder } from "../../mitteilungen/erinnerung";
import { ReminderSetting } from "../../mitteilungen/einstellung";
import { Card, List, Notice, Page, Row, Section } from "../../ui/bausteine";

export const metadata: Metadata = { title: "Konto – Health Tracker" };

export default async function AccountPage({ searchParams }: PageProps<"/konto">) {
  const { email } = await requirePerson();
  // Ohne Schlüssel für Mitteilungen gibt es keine Erinnerung.
  const publicKey = getPublicKey();
  const [{ keys, readKeys, transfers }, watch, reminder] = await Promise.all([getOverview(), getWatch(), publicKey ? getReminder() : undefined]);
  const host = (await headers()).get("host");
  const downloadFailed = (await searchParams).download === "fehler";
  return (
    <Page title="Konto">
      <div className={styles.person}><List><Row name={email} detail="Angemeldet" badge={{ icon: "person", color: "#5856d6" }} /></List></div>

      <Section title="Deine Uhr" footnote={`Danach richten sich nur die Hinweise in der App, nicht deine Werte.${watch === "garmin" ? " Verbunden ist Garmin noch nicht." : ""}`}>
        <WatchChoice watch={watch} />
      </Section>

      <Section title="Letzte Übertragungen">
        {transfers.length === 0 ? <Card><p>Noch keine Übertragung.</p></Card> : (
          <List label="Letzte Übertragungen">
            {transfers.map(({ id, received, accepted, rejected }) => (
              <Row key={id} name={received} value={`${accepted} ${accepted === 1 ? "Wert" : "Werte"}${rejected > 0 ? `, ${rejected} abgelehnt` : ""}`} />
            ))}
          </List>
        )}
      </Section>

      <Keys kind="send" keys={keys} optional={watch === "garmin"} />
      <Keys kind="read" keys={readKeys}>
        <Card><h3>Adresse für das Programm</h3><p className={styles.address}>https://{host}/api/read</p></Card>
      </Keys>

      <div id="daten">
        <Section title="Deine Daten">
          <div className={styles.stack}>
            {downloadFailed && <Notice tone="bad">Das Herunterladen hat nicht geklappt. Versuch es später noch einmal.</Notice>}
            <List>
              <Row name="Zum Tagebuch" badge={{ icon: "book", color: "#b84f14" }} href="/tagebuch" />
              <Row name="Freigaben" detail="Was das andere Konto sehen darf" badge={{ icon: "person", color: "#5856d6" }} href="/konto/freigaben" />
              <Row name="Daten herunterladen" detail="Alles, was hier über dich gespeichert ist, als Datei" badge={{ icon: "down", color: "#1a7f44" }} href="/konto/export" standalone />
              <Row name="Alle Daten löschen" detail="Mit Rückfrage, dein Konto bleibt" badge={{ icon: "close", color: "#b3001b" }} href="/konto/loeschen" />
            </List>
          </div>
        </Section>
      </div>

      <Section title="Dieses Gerät" footnote="Andere Geräte bleiben angemeldet.">
        <SignOut className={styles.signOut} />
      </Section>

      {/* Ganz unten: Was hier geht, weiß erst der Browser. Der Hinweis dazu würde alles darunter verschieben, während man tippt. */}
      {publicKey && reminder && (
        <Section title="Erinnerung" footnote="Sie kommt bis zu 30 Minuten nach der Uhrzeit, und nur, wenn an dem Tag noch nichts im Tagebuch steht. Auf dem Sperrbildschirm stehen keine Werte. Beim Abmelden endet sie auf diesem Gerät.">
          <ReminderSetting publicKey={publicKey} {...reminder} />
        </Section>
      )}
    </Page>
  );
}
