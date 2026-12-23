import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Actions, Badge, Button, ButtonLink, Card, Empty, Field, List, Notice, Page, Rating, Ring, Row, Section, Skeleton, SwitchRow, Tag, Tile, Tiles, ValueCard } from "../../ui/bausteine";
import { Sheet } from "../../ui/blatt";
import { Icon, iconNames } from "../../ui/symbole";
import styles from "./uebersicht.module.css";

export const metadata: Metadata = { title: "Bausteine – Health Tracker" };

/** Übersicht für uns beide: alles, woraus Module bestehen. In der echten App gibt es die Seite nicht. */
export default function BlocksPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <Page title="Bausteine" intro="Vorschau für neue Module. Alle Werte sind erfunden, der Code steht in ui/bausteine.tsx.">
      <Section title="Messwerte">
        <div className={styles.stack}>
          <ValueCard name="Schlaf" icon="moon" value="7:40" unit="Std." context="20 Minuten mehr als sonst" level="good" />
          <ValueCard name="Schritte" icon="steps" value="8.240" context="Gestern" />
          <ValueCard name="HRV" icon="pulse" value={null} />
          <ValueCard name="Blutsauerstoff" icon="heart" value={null} unavailable="Liefert Garmin nicht." />
        </div>
      </Section>
      <Section title="Bewertung">
        <div className={styles.line}><Rating level="good" /><Rating level="normal" /><Rating level="low" /><Tag>Stufe 2</Tag></div>
      </Section>
      <Section title="Fortschritt">
        <Card><div className={styles.line}><Ring name="Training diese Woche" value={3} goal={4} /><Ring name="Spaziergänge diese Woche" value={0} goal={5} /></div></Card>
      </Section>
      <Section title="Listen" footnote="Zahlen stehen rechts. Eine Zeile mit Pfeil führt weiter.">
        <List label="Beispiele">
          <Row name="Schlaf" detail="Dauer und Phasen" badge={{ icon: "moon", color: "#5856d6" }} href="/trends/schlaf" />
          <Row name="Ruhepuls" value="54" />
          <SwitchRow name="Erinnerung am Abend" detail="Täglich um 21 Uhr" />
        </List>
      </Section>
      <Section title="Kacheln">
        <Tiles>
          <Tile name="Tagebuch" detail="Stimmung und Notizen" badge={{ icon: "book", color: "#b84f14" }} href="/eintragen/tagebuch" />
          <Tile name="Ernährung" detail="Essen und Wasser" badge={{ icon: "fork", color: "#33801a" }} tag="Stufe 5" href="/eintragen/ernaehrung" />
        </Tiles>
      </Section>
      <Section title="Knöpfe" footnote="Höchstens ein kräftiger Knopf pro Seite.">
        <Actions>
          <ButtonLink look="primary" href="/bausteine">Speichern</ButtonLink>
          <Button icon="plus">Hinzufügen</Button>
          <Button pending>Wird gespeichert</Button>
          <Button look="danger">Löschen</Button>
          <Button look="plain">Abbrechen</Button>
        </Actions>
      </Section>
      <Section title="Blatt">
        <Sheet label="Blatt öffnen" title="Beispiel">
          <div className={styles.stack}><p>Für eine kurze Aufgabe, ohne die Seite zu verlassen.</p><Field label="Gewicht" inputMode="decimal" hint="In Kilogramm, zum Beispiel 72,4" /></div>
        </Sheet>
      </Section>
      <Section title="Eingaben">
        <div className={styles.stack}>
          <Field label="Name" placeholder="Zum Beispiel Lesen" hint="So heißt die Gewohnheit in der Liste." />
          <Field label="Ziel pro Woche" inputMode="numeric" defaultValue="12" error="Eine Woche hat nur sieben Tage. Trag höchstens 7 ein." />
        </div>
      </Section>
      <Section title="Hinweise">
        <div className={styles.stack}>
          <Notice>Der Kurzbefehl läuft, sobald du die ausgewählte App öffnest.</Notice>
          <Notice tone="good">Gespeichert.</Notice>
          <Notice tone="low">Seit zwei Tagen ist nichts angekommen.</Notice>
          <Notice tone="bad">Das Speichern hat nicht geklappt. Versuch es noch einmal.</Notice>
        </div>
      </Section>
      <Section title="Noch nichts da">
        <Empty icon="book" title="Noch kein Eintrag" action={<Button icon="plus">Ersten Eintrag machen</Button>}>Einträge vom selben Tag stehen hier untereinander.</Empty>
      </Section>
      <Section title="Laden"><Skeleton height={76} /></Section>
      <Section title="Symbole">
        <Card>
          <ul role="list" className={styles.icons}>{iconNames.map((name) => <li key={name}><Icon name={name} /><span>{name}</span></li>)}</ul>
          <div className={styles.line}><Badge icon="moon" color="#5856d6" /><Badge icon="heart" color="#d7263d" /><Badge icon="book" color="#b84f14" /></div>
        </Card>
      </Section>
    </Page>
  );
}
