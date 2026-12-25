import { Chart } from "../diagramme/diagramm";
import { type Period, localDay } from "../diagramme/zeitraum";
import { PeriodPicker } from "../diagramme/zeitraum-auswahl";
import { NEEDED, shiftDay } from "../heute/rechnen";
import { changeText, dateOf, dayName, valueText } from "../heute/texte";
import { getWatch } from "../konto/uhr";
import { ButtonLink, Loading, Section, Skeleton } from "../ui/bausteine";
import styles from "./herz.module.css";
import { type HrvKind, type Shown, beats, hrvCharts, latest, newerHrv } from "./rechnen";
import { getHeartIn, getLatestHeart } from "./werte";

export const TIME_ZONE = "Europe/Berlin";
/** So lang ist die Zeitachse des Takts. herz.module.css rechnet mit derselben Zahl. */
const SECONDS = 10;
const percent = (part: number) => `${Math.round(part * 1000) / 10}%`;

/** Noch so viele Tage bis zum eigenen Schnitt. Der gezeigte Tag zählt mit, denn morgen ist er ein Vergleichstag. */
function missingDays({ value, history }: Shown): number {
  const known = [...history.slice(1), value].filter((entry) => entry !== null).length;
  return Math.max(1, NEEDED - known);
}
const days = (count: number) => `${count} ${count === 1 ? "Tag" : "Tage"}`;

/** „Wie sonst“, „2 mehr als sonst“, oder was bis zum Vergleich noch fehlt. */
function compareText(name: "pulse" | "hrv", shown: Shown): string {
  const change = changeText(name, shown);
  if (change === null) return `Noch ${days(missingDays(shown))}, dann kennt die App deinen Schnitt`;
  return shown.effect === 0 ? change : `${change} als sonst`;
}

/** Ruhepuls und HRV der letzten Wochen. */
export async function HeartOverview() {
  const today = localDay(new Date(), TIME_ZONE);
  const [{ pulse, apple, garmin }, watch] = await Promise.all([getLatestHeart(), getWatch()]);
  const hrv = newerHrv(apple, garmin);
  const [shownPulse, shownHrv] = [latest("pulse", pulse, today), latest("hrv", hrv.days, today)];
  if (!shownPulse && !shownHrv) {
    const garminWatch = watch === "garmin";
    return (
      <Empty title="Noch kein Herzwert" account={!garminWatch}>
        {garminWatch ? "Deine Herzwerte erscheinen hier, sobald Garmin verbunden ist." : "Der Kurzbefehl auf dem iPhone schickt deine Herzwerte."}
      </Empty>
    );
  }
  return (
    <>
      {shownPulse
        ? <Pulse shown={shownPulse} today={today} />
        : <Empty title="Noch kein Ruhepuls">Deine HRV ist schon da. Der Ruhepuls erscheint hier, sobald die Uhr ihn schickt.</Empty>}
      {shownPulse && <Range shown={shownPulse} today={today} />}
      <Hrv shown={shownHrv} kind={hrv.kind} today={today} />
    </>
  );
}

const Empty = ({ title, account, children }: { title: string; account?: boolean; children: string }) => (
  <section className={styles.pulse} data-empty aria-label="Dein Ruhepuls">
    <div className={styles.readout}>
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
    {account && <ButtonLink look="secondary" href="/konto">Zum Konto</ButtonLink>}
  </section>
);

/** Die Zahl und darunter der Takt: je Schlag ein Strich an seiner echten Stelle. */
function Pulse({ shown, today }: { shown: Shown; today: string }) {
  const name = dayName(shown.day, today);
  const now = beats(Math.round(shown.value!), SECONDS);
  const usual = shown.usual && beats(Math.round(shown.usual.average), SECONDS);
  return (
    <section className={styles.pulse} aria-label="Dein Ruhepuls">
      <div className={styles.readout}>
        <p>{name}</p>
        <p className={styles.number}>{valueText("pulse", shown.value!)}<small>pro Min.</small></p>
        <p>{compareText("pulse", shown)}</p>
      </div>
      <div className={styles.rhythm}>
        <div className={styles.beat} role="img" aria-label={`${name} ${now.length} Schläge in zehn Sekunden${usual ? `, sonst ${usual.length}` : ""}`}>
          <Strokes label={name} at={now} />
          {usual && <Strokes label="Sonst" at={usual} usual />}
        </div>
        <p className={styles.caption}>So oft schlägt dein Herz in Ruhe in zehn Sekunden.</p>
      </div>
    </section>
  );
}

const Strokes = ({ label, at, usual }: { label: string; at: number[]; usual?: boolean }) => (
  <div>
    <span>{label}</span>
    <div className={styles.track} data-usual={usual || undefined}>
      {at.map((second) => <i key={second} style={{ "--at": second } as React.CSSProperties} />)}
    </div>
  </div>
);

/** Ein Punkt je Tag aus 30 Tagen. Das Band ist der Bereich, in dem ein Wert „wie sonst“ heißt. */
function Spread({ name, shown: { day, value, history, usual }, today }: { name: "pulse" | "hrv"; shown: Shown; today: string }) {
  const month = [...history.slice(-29), value];
  const known = month.filter((entry) => entry !== null);
  if (known.length < 2) return null;
  const all = usual ? [...known, usual.average - usual.limit, usual.average + usual.limit] : known;
  const [low, high] = [Math.min(...all) - 1, Math.max(...all) + 1];
  const at = (entry: number) => (entry - low) / (high - low);
  return (
    <>
      <div className={styles.spread} role="img" aria-label={`Letzte 30 Tage, ${known.length} mit Wert: ${valueText(name, Math.min(...known))} bis ${valueText(name, Math.max(...known))}`}>
        {usual && <i style={{ bottom: percent(at(usual.average - usual.limit)), height: percent((2 * usual.limit) / (high - low)) }} />}
        {month.map((entry, index) => entry !== null && <span key={index} data-now={index === 29 || undefined} style={{ left: percent(index / 29), bottom: percent(at(entry)) }} />)}
      </div>
      <div className={styles.ends} aria-hidden="true"><span>{dateOf(shiftDay(day, -29), today)}</span><span>{dayName(day, today)}</span></div>
    </>
  );
}

function Range({ shown, today }: { shown: Shown; today: string }) {
  const { usual } = shown;
  return (
    <Section title="Dein Bereich">
      <div className={styles.panel}>
        {usual
          ? <>
              <p className={styles.big}>{valueText("pulse", usual.average - usual.limit)} bis {valueText("pulse", usual.average + usual.limit)}<small>pro Min.</small></p>
              <p className={styles.quiet}>In diesem Bereich liegt dein Ruhepuls meistens.</p>
            </>
          : <p className={styles.quiet}>Noch {days(missingDays(shown))}, dann siehst du, in welchem Bereich dein Ruhepuls meistens liegt.</p>}
        <Spread name="pulse" shown={shown} today={today} />
      </div>
    </Section>
  );
}

const measured: Record<HrvKind, string> = { apple: "Apple misst sie über den Tag.", garmin: "Garmin misst sie in der Nacht." };

function Hrv({ shown, kind, today }: { shown: Shown | null; kind: HrvKind; today: string }) {
  if (!shown) {
    return (
      <Section title="HRV">
        <p className={styles.panel}>Zur HRV gibt es noch keinen Wert. Sie erscheint hier, sobald die Uhr sie schickt.</p>
      </Section>
    );
  }
  return (
    <Section title="HRV" footnote={`HRV ist die Schwankung der Abstände zwischen zwei Herzschlägen. ${measured[kind]}`}>
      <div className={styles.panel}>
        <p className={styles.label}>{dayName(shown.day, today)}</p>
        <p className={styles.big}>{valueText("hrv", shown.value!)}<small>ms</small></p>
        <p className={styles.quiet}>{compareText("hrv", shown)}</p>
        <Spread name="hrv" shown={shown} today={today} />
      </div>
    </Section>
  );
}

/** Woche, Monat und Jahr mit den gemeinsamen Diagrammen. Apple und Garmin stehen nie in einer Linie. */
export async function HeartHistory({ period, today }: { period: Period; today: string }) {
  const { pulse, apple, garmin } = await getHeartIn(period);
  return (
    <Section title="Verlauf" footnote="VO₂max, Blutsauerstoff, Temperatur und Blutdruck kommen später dazu.">
      <div className={styles.history}>
        <PeriodPicker period={period} today={today} />
        <Chart title="Ruhepuls" shape="line" format={{ unit: "pro Min." }} period={period} timeZone={TIME_ZONE} days={pulse} />
        {hrvCharts(apple, garmin).map(({ title, days: values }) => (
          <Chart key={title} title={title} shape="line" format={{ unit: "ms" }} period={period} timeZone={TIME_ZONE} days={values} />
        ))}
      </div>
    </Section>
  );
}

export const HeartLoading = ({ height }: { height: number }) => <Loading><div className={styles.loading}><Skeleton height={height} /></div></Loading>;
