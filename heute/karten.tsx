import { Icon } from "../ui/symbole";
import { icons } from "./erholung";
import styles from "./heute.module.css";
import { type Judged, type MetricName, type Reading, metrics, shiftDay } from "./rechnen";
import { changeText, dateOf, dayName, names, shortWeekday, valueText } from "./texte";

const units: Partial<Record<MetricName, string>> = { sleep: "Std.", pulse: "pro Min.", hrv: "ms" };
const percent = (part: number) => `${Math.round(part * 1000) / 10}%`;

/** Säulen ab null für die letzten sieben Tage, gepunktet der eigene Schnitt. Ein fehlender Tag bleibt ein Punkt. */
function Week({ name, day, reading: { value, history, usual } }: { name: MetricName; day: string; reading: Reading }) {
  const week = [...history.slice(-6), value];
  const known = week.filter((entry) => entry !== null);
  if (known.length === 0) return null;
  const top = Math.max(...known, usual?.average ?? 0) * 1.04;
  return (
    <div className={styles.week} role="img" aria-label={`Letzte 7 Tage, ${known.length} mit Wert: ${valueText(name, Math.min(...known))} bis ${valueText(name, Math.max(...known))}`}>
      <div className={styles.bars}>
        {week.map((entry, index) => <span key={index} data-missing={entry === null || undefined} style={entry === null ? undefined : { height: percent(entry / top) }} />)}
        {usual && <i style={{ bottom: percent(usual.average / top) }} />}
      </div>
      <div className={styles.weekdays}>{week.map((_, index) => <span key={index}>{shortWeekday(shiftDay(day, index - 6))}</span>)}</div>
    </div>
  );
}

/** Ein Punkt je Tag aus zwei Wochen. Der Streifen ist der Bereich, in dem ein Wert „wie sonst“ heißt. */
function Fortnight({ name, reading: { value, history, usual } }: { name: MetricName; reading: Reading }) {
  const days = [...history.slice(-13), value];
  const known = days.filter((entry) => entry !== null);
  if (known.length === 0) return null;
  const all = usual ? [...known, usual.average - usual.limit, usual.average + usual.limit] : known;
  const [low, high] = [Math.min(...all) - 1, Math.max(...all) + 1];
  const at = (entry: number) => (entry - low) / (high - low);
  return (
    <div className={styles.fortnight} role="img" aria-label={`Letzte 14 Tage, ${known.length} mit Wert: ${valueText(name, Math.min(...known))} bis ${valueText(name, Math.max(...known))}`}>
      {usual && <i style={{ bottom: percent(at(usual.average - usual.limit)), height: percent((2 * usual.limit) / (high - low)) }} />}
      {days.map((entry, index) => entry !== null && <span key={index} data-now={index === 13 || undefined} style={{ left: percent(index / 13), bottom: percent(at(entry)) }} />)}
    </div>
  );
}

function MetricCard({ name, judged, wide }: { name: MetricName; judged: Judged; wide?: boolean }) {
  const reading = judged[name];
  const change = changeText(name, reading);
  return (
    <div className={styles.metric} role="group" aria-label={names[name]} data-metric={name} data-wide={wide || undefined}>
      <p className={styles.name}><Icon name={icons[name]} />{names[name]}</p>
      {reading.value === null
        ? <p className={styles.missing}>Kein Wert</p>
        : <p className={styles.number}>{valueText(name, reading.value)}{units[name] && <small>{units[name]}</small>}</p>}
      {change && <p className={styles.change}>{change}{reading.effect !== 0 && " als sonst"}</p>}
      {wide ? <Week name={name} day={judged.day} reading={reading} /> : <Fortnight name={name} reading={reading} />}
    </div>
  );
}

/** Die Werte des neuesten Tags. */
export function Metrics({ judged, today }: { judged: Judged; today: string }) {
  const name = dayName(judged.day, today);
  const date = dateOf(judged.day, today);
  return (
    <section className={styles.metrics} aria-labelledby="werte">
      <div className={styles.head}><h2 id="werte">{name}</h2>{name !== date && <p>{date}</p>}</div>
      <div className={styles.grid}>
        <MetricCard name="sleep" judged={judged} wide />
        <MetricCard name="pulse" judged={judged} />
        <MetricCard name="hrv" judged={judged} />
        <MetricCard name="steps" judged={judged} wide />
      </div>
      {metrics.some((metric) => judged[metric].usual) && <p className={styles.legend}>„Sonst“ ist dein Schnitt der 30 Tage davor. Er ist gepunktet, der farbige Streifen ist dein üblicher Bereich.</p>}
    </section>
  );
}
