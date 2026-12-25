import { Icon } from "../ui/symbole";
import { icons } from "./erholung";
import styles from "./heute.module.css";
import { type Judged, type MetricName, type Reading, unusual } from "./rechnen";
import { changeText, names, rangeText, unusualTitle } from "./texte";

/** Die Schiene mit dem üblichen Bereich in der Mitte und dem Wert dort, wo er wirklich liegt. */
function Track({ value, usual }: { value: number; usual: NonNullable<Reading["usual"]> }) {
  const distance = (value - usual.average) / usual.limit;
  // Der Rand der Schiene, gemessen in halben Bereichen. Sehr weite Werte machen den Bereich schmaler.
  const edge = Math.max(3, Math.abs(distance) * 1.12);
  const at = (place: number) => `${50 + (place / edge) * 50}%`;
  return (
    <div className={styles.track} aria-hidden="true">
      <i style={{ left: at(-1), right: at(-1) }} />
      <b style={{ left: at(distance) }} />
    </div>
  );
}

function Outlier({ name, reading }: { name: MetricName; reading: Reading }) {
  if (reading.value === null || !reading.usual) return null;
  return (
    <li className={styles.outlier} data-metric={name}>
      <p className={styles.name}><Icon name={icons[name]} />{names[name]}</p>
      <p className={styles.distance}>{changeText(name, reading)}</p>
      <Track value={reading.value} usual={reading.usual} />
      <p className={styles.range}>{rangeText(name, reading.usual)}</p>
    </li>
  );
}

/** Erscheint nur, wenn mehrere Werte am selben Tag weit außerhalb des eigenen Bereichs liegen. */
export function Hint({ judged, today }: { judged: Judged; today: string }) {
  const found = unusual(judged);
  if (found.length === 0) return null;
  return (
    <section className={styles.unusual} aria-labelledby="hinweis">
      <h2 id="hinweis">{unusualTitle(found.length, judged.day, today)}</h2>
      <ul role="list">{found.map((name) => <Outlier key={name} name={name} reading={judged[name]} />)}</ul>
      <p className={styles.note}>Verglichen mit deinen 30 Tagen davor. Der farbige Streifen ist dein üblicher Bereich.</p>
    </section>
  );
}
