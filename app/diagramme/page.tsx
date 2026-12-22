import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Chart } from "../../diagramme/diagramm";
import styles from "../../diagramme/diagramme.module.css";
import { inventedDays, inventedHours } from "../../diagramme/erfunden";
import { localDay, parsePeriod } from "../../diagramme/zeitraum";
import { PeriodPicker } from "../../diagramme/zeitraum-auswahl";

export const metadata: Metadata = { title: "Diagramme – Health Tracker" };

const timeZone = "Europe/Berlin";

/** Vorschau der Diagramme mit erfundenen Werten. Mit echten Werten kommen sie ab 2.3 und 2.4 in die App. */
export default async function ChartsPage({ searchParams }: PageProps<"/diagramme">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  const now = new Date();
  const today = localDay(now, timeZone);
  const period = parsePeriod(await searchParams, today);
  const shared = { period, timeZone };
  return (
    <main className={styles.preview}>
      <h1>Diagramme</h1>
      <p>Vorschau. Alle Werte sind erfunden.</p>
      <PeriodPicker period={period} today={today} />
      <div className={styles.cards}>
        <Chart {...shared} title="Schritte" shape="bars" format={{ unit: "Schritte" }} days={inventedDays("steps", today)} />
        <Chart {...shared} title="Schlafdauer" shape="bars" format="duration" days={inventedDays("sleep_minutes", today)} />
        {period.view === "tag"
          ? <Chart {...shared} title="Puls" shape="line" format={{ unit: "Schläge/min" }} days={[]} hours={inventedHours(period.day, now)} />
          : <Chart {...shared} title="Ruhepuls" shape="line" format={{ unit: "Schläge/min" }} days={inventedDays("resting_hr", today)} />}
        <Chart {...shared} title="Gewicht" shape="line" format={{ unit: "kg", digits: 1 }} days={inventedDays("weight", today)} />
        <Chart {...shared} title="Blutsauerstoff" shape="line" format={{ unit: "%" }} days={[]} unavailable="Liefert Garmin nicht." />
      </div>
    </main>
  );
}
