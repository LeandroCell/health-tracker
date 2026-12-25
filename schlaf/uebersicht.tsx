import { Chart } from "../diagramme/diagramm";
import { formatValue } from "../diagramme/werte";
import { type Period, localDay } from "../diagramme/zeitraum";
import { PeriodPicker } from "../diagramme/zeitraum-auswahl";
import { NEEDED } from "../heute/rechnen";
import { shortWeekday, valueText } from "../heute/texte";
import { getWatch } from "../konto/uhr";
import { ButtonLink, Loading, Section, Skeleton } from "../ui/bausteine";
import { Moon } from "./mond";
import { Nights } from "./naechte";
import { type Sleep, summarize } from "./rechnen";
import styles from "./schlaf.module.css";
import { balanceText, binsOf, compareText, lengthText, nightName } from "./texte";
import { getLatestNights, getNightsIn } from "./werte";

export const TIME_ZONE = "Europe/Berlin";
const percent = (part: number) => `${Math.round(part * 1000) / 10}%`;
const time = (minutes: number) => valueText("sleep", minutes);

/** Alles, was die Seite über die letzten Wochen sagt. */
export async function SleepOverview() {
  const today = localDay(new Date(), TIME_ZONE);
  const [latest, watch] = await Promise.all([getLatestNights(), getWatch()]);
  const sleep = summarize(latest, today);
  const garmin = watch === "garmin";
  if (!sleep) return <NoNight garmin={garmin} />;
  const nights = sleep.calendar.map(({ day, value, share, state }) => {
    const name = nightName(day, today);
    const change = value === null ? "" : compareText(value, sleep);
    return { day, share, state, name, change, time: value === null ? "" : time(value), label: `${name}: ${value === null ? "kein Wert" : `${formatValue(value, "duration")}, ${change}`}` };
  });
  return (
    <>
      <Nights
        nights={nights}
        latest={sleep.night.day}
        weekdays={sleep.calendar.slice(0, 7).map(({ day }) => shortWeekday(day))}
        hint={sleep.compared === "usual"
          ? `Voll ist der Mond, wenn du so lange geschlafen hast wie sonst: ${lengthText(sleep.full)} im Schnitt.`
          : "Voll ist der Mond bei deiner längsten Nacht. Später gilt dein eigener Schnitt."}
      />
      <Balance balance={sleep.balance} />
      <Regularity spread={sleep.spread} known={sleep.known} garmin={garmin} />
    </>
  );
}

const NoNight = ({ garmin }: { garmin: boolean }) => (
  <section className={styles.night} data-empty aria-labelledby="leer">
    <div className={styles.now}>
      <Moon share={0} />
      <div className={styles.readout}>
        <h2 id="leer">Noch keine Nacht</h2>
        <p>{garmin ? "Dein Schlaf erscheint hier, sobald Garmin verbunden ist." : "Der Kurzbefehl auf dem iPhone schickt deinen Schlaf."} Mit der ersten Nacht geht hier der Mond auf.</p>
      </div>
      {!garmin && <ButtonLink look="secondary" href="/konto">Zum Konto</ButtonLink>}
    </div>
  </section>
);

/** Säulen über und unter der Linie. Die Linie ist der eigene Schnitt. */
function Balance({ balance }: { balance: Sleep["balance"] }) {
  if (!balance) {
    return (
      <Section title="Schlafkonto">
        <p className={styles.panel}>Hier siehst du, ob sich über die Woche Schlaf ansammelt oder fehlt. Dafür braucht die App {NEEDED} Nächte zum Vergleich und danach noch sieben.</p>
      </Section>
    );
  }
  const { changes, total, nights, average } = balance;
  const known = changes.flatMap(({ change }) => change ?? []);
  // Mindestens eine Stunde, sonst sähen fünf Minuten riesig aus.
  const top = Math.max(60, ...known.map(Math.abs));
  const spoken = changes.map(({ day, change }) => `${shortWeekday(day)} ${change === null ? "kein Wert" : balanceText(change).toLowerCase()}`).join(", ");
  return (
    <Section title="Schlafkonto" footnote={`Die Linie ist dein Schnitt der 30 Nächte davor: ${lengthText(average)}`}>
      <div className={styles.panel}>
        <p className={styles.big}>{balanceText(total)}</p>
        <p className={styles.quiet}>zusammen in {nights === 1 ? "einer Nacht" : `${nights} Nächten`} der letzten Woche</p>
        <div className={styles.balance} role="img" aria-label={spoken}>
          {changes.map(({ day, change }) => (
            <span key={day}>
              {change === null ? <i data-missing /> : <i data-less={change < 0 || undefined} style={{ height: percent(Math.abs(change) / top / 2) }} />}
            </span>
          ))}
        </div>
        <div className={styles.weekdays} aria-hidden="true">{changes.map(({ day }) => <span key={day}>{shortWeekday(day)}</span>)}</div>
      </div>
    </Section>
  );
}

/** Jede Nacht ist ein Punkt. Kräftig ist die mittlere Hälfte. */
function Regularity({ spread, known, garmin }: { spread: Sleep["spread"]; known: number; garmin: boolean }) {
  if (!spread) {
    const missing = Math.max(1, NEEDED - known);
    return (
      <Section title="Regelmäßigkeit">
        <p className={styles.panel}>Noch {missing} {missing === 1 ? "Nacht" : "Nächte"}, dann siehst du, wie ähnlich lang deine Nächte sind.</p>
      </Section>
    );
  }
  const { low, high, values } = spread;
  const { start, step, counts } = binsOf(values);
  const end = start + step * counts.length;
  const hours = Array.from({ length: Math.floor(end / 60) - Math.ceil(start / 60) + 1 }, (_, index) => Math.ceil(start / 60) + index);
  const every = Math.ceil(hours.length / 5);
  const inner = (place: number) => start + step * (place + 1) > low && start + step * place <= high;
  return (
    <Section title="Regelmäßigkeit" footnote={`Gemeint ist die Dauer. Wann du einschläfst und welche Phasen du hast, ${garmin ? "zeigt diese Seite noch nicht" : "schickt der Kurzbefehl noch nicht"}.`}>
      <div className={styles.panel}>
        <p className={styles.big}>{time(low)} bis {time(high)}<small>Std.</small></p>
        <p className={styles.quiet}>So lang war die mittlere Hälfte deiner letzten {values.length} Nächte.</p>
        <div className={styles.dots} role="img" aria-label={`Kürzeste Nacht ${formatValue(Math.min(...values), "duration")}, längste ${formatValue(Math.max(...values), "duration")}`} style={{ "--places": counts.length, "--tallest": Math.max(...counts) } as React.CSSProperties}>
          {counts.map((count, place) => <span key={place} data-inner={inner(place) || undefined}>{Array.from({ length: count }, (_, index) => <i key={index} />)}</span>)}
        </div>
        <div className={styles.hours} aria-hidden="true">
          {hours.map((hour, index) => index % every === 0 && <span key={hour} style={{ left: percent((hour * 60 - start) / (end - start)) }}>{hour}:00</span>)}
        </div>
      </div>
    </Section>
  );
}

/** Woche, Monat und Jahr mit den gemeinsamen Diagrammen. */
export async function SleepHistory({ period, today }: { period: Period; today: string }) {
  return (
    <Section title="Verlauf">
      <div className={styles.history}>
        <PeriodPicker period={period} today={today} />
        <Chart title="Schlafdauer" shape="bars" format="duration" period={period} timeZone={TIME_ZONE} days={await getNightsIn(period)} />
      </div>
    </Section>
  );
}

export const SleepLoading = ({ height }: { height: number }) => <Loading><div className={styles.loading}><Skeleton height={height} /></div></Loading>;
