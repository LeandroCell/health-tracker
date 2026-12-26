import type { Metadata } from "next";
import { type Format, formatValue } from "../../../diagramme/werte";
import { getBothSides, getShares } from "../../../freigaben/daten";
import { type Shareable, shareable } from "../../../freigaben/messwerte";
import { compare } from "../../../freigaben/vergleich";
import styles from "../../../freigaben/vergleich.module.css";
import { shiftDay } from "../../../heute/rechnen";
import { requirePerson } from "../../../konto/sitzung";
import { Actions, ButtonLink, Card, Empty, Page, Section } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Vergleich – Health Tracker" };

const DAYS = 30;
const formats: Record<Shareable, Format> = { steps: { unit: "Schritte" }, sleep_minutes: "duration", resting_hr: { unit: "Schläge/min" }, hrv_sdnn: { unit: "ms" }, hrv_garmin: { unit: "ms" } };

export default async function ComparePage() {
  await requirePerson();
  // Der Server rechnet in UTC. Ein Tag mehr nach vorn, damit auch östlich davon der heutige Tag dabei ist.
  const today = new Date().toISOString().slice(0, 10);
  const [shares, { mine, theirs }] = await Promise.all([getShares(), getBothSides(shiftDay(today, -DAYS), shiftDay(today, 1))]);
  const rows = compare(shares, mine, theirs);
  const text = (metric: Shareable, value: number | null) => (value === null ? "keine Angabe" : formatValue(value, formats[metric]));
  return (
    <Page title="Vergleich" back={{ href: "/wir", name: "Wir" }} intro="Dieselben Tage, zwei Personen. Zu sehen ist nur, was beide freigegeben haben.">
      {rows.length === 0 ? (
        <Empty icon="swap" title="Noch nichts zu vergleichen">Sobald ihr beide denselben Messwert freigebt und Werte da sind, steht er hier.</Empty>
      ) : (
        <Section title={`Letzte ${DAYS} Tage`} footnote="Schnitt über die Tage, an denen beide einen Wert haben. Körper sind verschieden: Ein höherer oder niedrigerer Wert ist deshalb nicht besser oder schlechter.">
          <div className={styles.stack}>
            {rows.map(({ metric, days, mine, theirs }) => (
              <Card key={metric}>
                <h3>{shareable[metric]}</h3>
                <dl className={styles.pair}>
                  <div><dt>Du</dt><dd>{text(metric, mine)}</dd></div>
                  <div><dt>Andere Person</dt><dd>{text(metric, theirs)}</dd></div>
                </dl>
                <p className={styles.days}>{days === 0 ? "Noch kein gemeinsamer Tag" : days === 1 ? "Ein gemeinsamer Tag" : `Aus ${days} gemeinsamen Tagen`}</p>
              </Card>
            ))}
          </div>
        </Section>
      )}
      <Actions><ButtonLink href="/konto/freigaben">Freigaben ändern</ButtonLink></Actions>
    </Page>
  );
}
