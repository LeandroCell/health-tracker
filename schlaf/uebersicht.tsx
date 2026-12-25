import { Chart } from "../diagramme/diagramm";
import { formatValue } from "../diagramme/werte";
import { type Period, localDay } from "../diagramme/zeitraum";
import { PeriodPicker } from "../diagramme/zeitraum-auswahl";
import { NEEDED, shiftDay } from "../heute/rechnen";
import { shortWeekday, valueText } from "../heute/texte";
import { getWatch } from "../konto/uhr";
import { ButtonLink, Loading, Section, Skeleton } from "../ui/bausteine";
import { Moon } from "./mond";
import { Nights } from "./naechte";
import { Aurora } from "./nordlicht";
import sky from "./nordlicht.module.css";
import { type PhaseNight, typicalTimes } from "./phasen";
import { type Sleep, summarize } from "./rechnen";
import styles from "./schlaf.module.css";
import { lightOf } from "./strahlen";
import { balanceText, binsOf, compareText, lengthText, nightName, phasesText } from "./texte";
import { Depth } from "./tiefe";
import { getLatestNights, getNightsIn, getPhaseNights, getPhasesIn } from "./werte";

export const TIME_ZONE = "Europe/Berlin";
const percent = (part: number) => `${Math.round(part * 1000) / 10}%`;
const time = (minutes: number) => valueText("sleep", minutes);

/** Alles, was die Seite über die letzten Wochen sagt. */
export async function SleepOverview() {
  const today = localDay(new Date(), TIME_ZONE);
  const [latest, phases, watch] = await Promise.all([getLatestNights(), getPhaseNights(), getWatch()]);
  const sleep = summarize(latest, today);
  if (!sleep) return <NoNight garmin={watch === "garmin"} />;
  // Hat eine der fünf Wochen Phasen, behält jede Nacht den Platz dafür. Sonst spränge der Kalender beim Antippen.
  const withPhases = sleep.calendar.some(({ day }) => phases.has(day));
  const nights = sleep.calendar.map(({ day, value, share, state }) => {
    const name = nightName(day, today);
    const change = value === null ? "" : compareText(value, sleep);
    return { day, share, state, name, change, ...(withPhases && state === "night" && { phases: phasesText(phases.get(day)) }), time: value === null ? "" : time(value), label: `${name}: ${value === null ? "kein Wert" : `${formatValue(value, "duration")}, ${change}`}` };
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
      <Regularity spread={sleep.spread} known={sleep.known} />
      <Times nights={[...phases.values()].filter(({ day }) => day <= sleep.night.day)} latest={sleep.night.day} />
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
function Regularity({ spread, known }: { spread: Sleep["spread"]; known: number }) {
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
    <Section title="Regelmäßigkeit" footnote="Gemeint ist die Dauer, nicht die Uhrzeit.">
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

const SHOWN = 14;

/** Jede Nacht hängt vom Einschlafen bis zum Aufwachen herab. Die Farbe folgt der Uhrzeit, von der Nacht in den Morgen. */
function Times({ nights, latest }: { nights: PhaseNight[]; latest: string }) {
  const last = nights.at(-1);
  if (!last) {
    return (
      <Section title="Schlafzeiten">
        <p className={styles.panel}>Hier siehst du, wann du einschläfst und aufwachst. Dafür fehlen noch Nächte mit Uhrzeiten.</p>
      </Section>
    );
  }
  const usual = typicalTimes(nights);
  const byDay = new Map(nights.map((night) => [night.day, night]));
  const days = Array.from({ length: SHOWN }, (_, index) => shiftDay(latest, index - SHOWN + 1));
  const shown = days.flatMap((day) => byDay.get(day) ?? []);
  // Die letzte Nacht mit Uhrzeiten kann länger her sein. Dann zeigt die Fläche nur, was der Text sagt.
  const scale = shown.length ? shown : [last];
  const start = Math.floor(Math.min(...scale.map(({ bed }) => bed)) / 60) * 60;
  const end = Math.ceil(Math.max(...scale.map(({ rise }) => rise)) / 60) * 60;
  const every = Math.ceil((end - start) / 60 / 5);
  const hours = Array.from({ length: Math.floor((end - start) / 60 / every) + 1 }, (_, index) => start / 60 + index * every);
  const down = (minutes: number) => percent((minutes - start) / (end - start));
  const missing = NEEDED - nights.length;
  return (
    <Section title="Schlafzeiten" footnote={usual ? "Das Band zeigt, wann du sonst einschläfst." : undefined}>
      <div className={styles.panel}>
        <p className={styles.big}>{usual ? `${usual.low} bis ${usual.high}` : `${last.asleep} bis ${last.awake}`}<small>Uhr</small></p>
        <p className={styles.quiet}>{usual
          ? `In dieser Zeit bist du in der mittleren Hälfte der letzten ${usual.nights} Nächte eingeschlafen.`
          : `So hast du zuletzt geschlafen. Noch ${missing} ${missing === 1 ? "Nacht" : "Nächte"}, dann siehst du, wann du sonst einschläfst.`}</p>
        <div className={styles.times} role="img" aria-label={shown.map(({ day, asleep, awake }) => `${shortWeekday(day)} ${asleep} bis ${awake}`).join(", ")}>
          <div className={styles.clock}>{hours.map((hour) => <span key={hour} style={{ top: down(hour * 60) }}>{(hour + 18) % 24}:00</span>)}</div>
          <div className={styles.hanging}>
            {hours.map((hour) => <hr key={hour} style={{ top: down(hour * 60) }} />)}
            {usual && <b style={{ top: down(Math.max(start, usual.from)), height: percent(Math.max(0, usual.to - Math.max(start, usual.from)) / (end - start)) }} />}
            {days.map((day) => {
              const night = byDay.get(day);
              return <span key={day}>{night ? <i style={{ "--top": (night.bed - start) / (end - start), "--part": (night.rise - night.bed) / (end - start) } as React.CSSProperties} /> : <i data-missing />}</span>;
            })}
          </div>
        </div>
        <div className={styles.weekdays} data-half aria-hidden="true">{days.map((day, index) => index % 2 === 1 && <span key={day}>{shortWeekday(day)}</span>)}</div>
      </div>
    </Section>
  );
}

/** Woche, Monat und Jahr mit den gemeinsamen Diagrammen. */
export async function SleepHistory({ period, today }: { period: Period; today: string }) {
  const [days, phases] = await Promise.all([getNightsIn(period), getPhasesIn(period)]);
  const light = lightOf(phases.values(), period, today, TIME_ZONE);
  const night = period.view === "tag" && phases.get(period.day);
  return (
    <Section title="Verlauf">
      <div className={styles.history}>
        <PeriodPicker period={period} today={today} />
        {light && <Aurora key={`${period.view} ${light.rays[0]!.day}`} light={light} />}
        {night && <section className={sky.sky} data-single aria-label="Phasen dieser Nacht"><Depth key={night.day} night={phasesText(night)} /></section>}
        <Chart title="Schlafdauer" shape="bars" format="duration" period={period} timeZone={TIME_ZONE} days={days} />
      </div>
    </Section>
  );
}

export const SleepLoading = ({ height }: { height: number }) => <Loading><div className={styles.loading}><Skeleton height={height} /></div></Loading>;
