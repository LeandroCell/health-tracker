import styles from "./diagramme.module.css";
import { Plot } from "./flaeche";
import { type DayValue, type Format, type HourValue, axisOf, dayPoints, formatValue, hourPoints, summaryOf, valuesIn } from "./werte";
import type { Period } from "./zeitraum";

type Props = {
  title: string;
  /** Säulen beginnen bei 0 und passen zu Mengen (Schritte, Schlaf). Linien passen zu Messwerten (Puls, Gewicht). */
  shape: "bars" | "line";
  format: Format;
  period: Period;
  timeZone: string;
  days: DayValue[];
  /** Nur für die Tagesansicht. Ohne Stundenwerte steht dort der Tageswert als Zahl. */
  hours?: HourValue[];
  /** Grund, warum es diesen Wert gar nicht gibt, zum Beispiel „Liefert Garmin nicht.“ */
  unavailable?: string;
};

/** Ein Messwert in einem Zeitraum. Alle Texte entstehen auf dem Server, damit der Browser sie nicht anders schreibt. */
export function Chart({ title, shape, format, period, timeZone, days, hours, unavailable }: Props) {
  const content = () => {
    if (unavailable) return <Message title={title}>{unavailable}</Message>;

    const byHour = period.view === "tag" && hours !== undefined && hours.length > 0;
    if (period.view === "tag" && !byHour) {
      const [value] = valuesIn(period, days);
      if (value === undefined) return <Message title={title}>Keine Werte in diesem Zeitraum</Message>;
      return <div className={styles.header}><div><h2>{title}</h2><p className={styles.value}>{formatValue(value, format)}</p></div></div>;
    }

    const points = byHour ? hourPoints(period.day, timeZone, hours, format) : dayPoints(period, days, format);
    const shown = points.flatMap(({ value, low, high }) => (value === null ? [] : [low ?? value, value, high ?? value]));
    if (shown.length === 0) return <Message title={title}>Keine Werte in diesem Zeitraum</Message>;

    const summary = byHour
      ? summaryOf(points.flatMap(({ value }) => value ?? []), format, "Stunde", "Stunden")
      : summaryOf(valuesIn(period, days), format, "Tag", "Tagen");
    return (
      <>
        {/* Der Schlüssel verwirft die Auswahl, sobald ein anderer Zeitraum erscheint. */}
        <Plot key={`${period.view} ${points[0]!.key}`} title={title} shape={shape} points={points} ticks={axisOf(shown, shape === "bars", format)} summary={summary} />
        <details className={styles.table}>
          <summary>Als Tabelle</summary>
          <table>
            <thead><tr><th scope="col">{byHour ? "Uhrzeit" : period.view === "jahr" ? "Monat" : "Tag"}</th><th scope="col">{title}</th></tr></thead>
            <tbody>
              {points.map(({ key, label, text, detail }) => (
                <tr key={key}><th scope="row">{label}</th><td>{text}{detail && <small>{detail}</small>}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </>
    );
  };
  return <section className={styles.card} aria-label={title}>{content()}</section>;
}

function Message({ title, children }: { title: string; children: string }) {
  return <><h2>{title}</h2><p className={styles.message}>{children}</p></>;
}
