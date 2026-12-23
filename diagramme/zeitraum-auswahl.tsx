import Link from "next/link";
import styles from "./diagramme.module.css";
import { type Period, periodTitle, shiftPeriod, views } from "./zeitraum";

const names = { tag: "Tag", woche: "Woche", monat: "Monat", jahr: "Jahr" };
const neighbours = {
  tag: ["Voriger Tag", "Nächster Tag"],
  woche: ["Vorige Woche", "Nächste Woche"],
  monat: ["Voriger Monat", "Nächster Monat"],
  jahr: ["Voriges Jahr", "Nächstes Jahr"],
} as const;

const address = ({ view, day }: Period) => `?ansicht=${view}&tag=${day}`;

/** Ansicht und Zeitraum für alle Diagramme einer Seite. Die Auswahl steht in der Adresse, siehe parsePeriod(). */
export function PeriodPicker({ period, today }: { period: Period; today: string }) {
  const [before, after] = neighbours[period.view];
  return (
    <nav className={styles.picker} aria-label="Zeitraum">
      <div className={styles.views}>
        {views.map((view) => (
          <Link key={view} href={address({ view, day: period.day })} scroll={false} aria-current={view === period.view ? "true" : undefined}>{names[view]}</Link>
        ))}
      </div>
      <div className={styles.stepper}>
        <Step period={period} target={shiftPeriod(period, -1, today)} name={before} path="M15 5l-7 7 7 7" />
        <p data-testid="zeitraum" aria-live="polite">{periodTitle(period)}</p>
        <Step period={period} target={shiftPeriod(period, 1, today)} name={after} path="M9 5l7 7-7 7" />
      </div>
    </nav>
  );
}

function Step({ period, target, name, path }: { period: Period; target: Period | null; name: string; path: string }) {
  // Am Ende bleibt der Link stehen und führt zum selben Zeitraum. Verschwände er, ginge der Tastatur die Stelle verloren.
  return (
    <Link href={address(target ?? period)} scroll={false} aria-label={name} aria-disabled={target ? undefined : true}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
    </Link>
  );
}
