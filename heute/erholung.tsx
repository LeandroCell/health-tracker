import { Tag } from "../ui/bausteine";
import styles from "./heute.module.css";

/** Platz der Erholung. Der Bogen erklärt die drei Stufen, er zeigt noch keinen Wert. Gerechnet wird ab Aufgabe 1.8. */
export function Recovery() {
  return (
    <section className={styles.recovery} aria-labelledby="erholung">
      <div className={styles.arc} aria-hidden="true">
        <svg viewBox="0 0 200 112">
          <path d="M16 100A84 84 0 0 1 53.4 30" stroke="var(--low)" />
          <path d="M65.6 23.4A84 84 0 0 1 134.4 23.4" stroke="var(--control-border)" />
          <path d="M146.6 30A84 84 0 0 1 184 100" stroke="var(--good)" />
        </svg>
        <p><span>Niedrig</span><span>Normal</span><span>Gut</span></p>
      </div>
      <div>
        <h2 id="erholung">Erholung</h2>
        <p>Vergleicht Schlaf, Ruhepuls und HRV mit deinem Schnitt der letzten 30 Tage und nennt immer den Grund.</p>
        <Tag>Ab 14 Tagen mit Werten</Tag>
      </div>
    </section>
  );
}
