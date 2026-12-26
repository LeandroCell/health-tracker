import { Card, Section } from "../ui/bausteine";
import { type Course, HALF_LIFE, aboutMg, roundMg } from "./koffein";
import styles from "./verlauf.module.css";
import { localTime } from "./zeit";

const HOUR = 60 * 60 * 1000;
const [WIDTH, HEIGHT] = [600, 160];

/** Geschätztes Koffein im Körper bis zur üblichen Schlafenszeit. */
export function CaffeineCourse({ course, timeZone, bedtimeKnown }: { course: Course; timeZone: string; bedtimeKnown: boolean }) {
  const { start, end, points, atEnd } = course;
  const now = points.findLast(({ at }) => at <= course.at)!;
  const clock = (at: number) => localTime(new Date(at), timeZone).slice(11).replace(/^0/, "");
  const highest = Math.max(...points.map(({ high }) => high));
  const step = [25, 50, 100, 200, 500, 1000].find((size) => highest / size < 3) ?? 2000;
  const lines = [1, 2].map((count) => count * step).filter((mg) => mg <= highest);
  const across = (at: number) => (at - start) / (end - start);
  const up = (mg: number) => mg / (highest * 1.08);
  const path = (key: "low" | "usual" | "high", list = points) => list.map((point) => `${(across(point.at) * WIDTH).toFixed(1)} ${((1 - up(point[key])) * HEIGHT).toFixed(1)}`).join(" L");
  // Volle Stunden, die sich durch 6 teilen lassen, mit Abstand zur Schlafenszeit am rechten Rand.
  const hours = Array.from({ length: Math.ceil((end - start) / HOUR) }, (_, index) => Math.ceil(start / HOUR) * HOUR + index * HOUR)
    .filter((at) => Number(localTime(new Date(at), timeZone).slice(11, 13)) % 6 === 0 && across(at) > 0.04 && across(at) < 0.8);
  const until = bedtimeKnown ? `Zur üblichen Schlafenszeit, gegen ${clock(end)} Uhr` : "Um Mitternacht";
  const spread = atEnd.high < 5 ? null : `Je nach Person ${roundMg(atEnd.low)} bis ${roundMg(atEnd.high)} mg`;
  return (
    <Section title="Koffein im Körper" footnote={<>
      Geschätzt aus deinen Einträgen der letzten 48 Stunden, mit {HALF_LIFE.usual} Stunden Halbwertszeit: So lange dauert es im Mittel, bis die Hälfte abgebaut ist.
      Bei gesunden Erwachsenen sind es {HALF_LIFE.short} bis {HALF_LIFE.long} Stunden, das zeigt die helle Fläche. Schwangerschaft, Medikamente und die Leber ändern den Abbau.
      Quelle: <a className={styles.source} href="https://www.efsa.europa.eu/sites/default/files/corporate_publications/files/efsaexplainscaffeine150527.pdf">EFSA, 2015</a>.
      {!bedtimeKnown && " Sobald 14 Nächte mit Schlafphasen da sind, reicht die Kurve bis zu deiner üblichen Schlafenszeit."}
    </>}>
      <Card>
        <dl className={styles.values}>
          <div>
            <dt>Jetzt</dt>
            <dd>{aboutMg(course.now)}</dd>
          </div>
          <div>
            <dt>{until}</dt>
            <dd>{aboutMg(atEnd.usual)}</dd>
            {spread && <dd className={styles.spread}>{spread}</dd>}
          </div>
        </dl>
        <div className={styles.plot} role="img" aria-label={`Kurve von ${clock(start)} bis ${clock(end)} Uhr. Die Werte stehen darüber.`}>
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
            <path className={styles.range} d={`M${path("high")} L${path("low", points.toReversed())}Z`} />
            <path className={styles.ahead} d={`M${path("usual")}`} />
            <path className={styles.line} d={`M${path("usual", points.filter(({ at }) => at <= now.at))}`} />
          </svg>
          {lines.map((mg) => <span key={mg} className={styles.level} style={{ bottom: `${up(mg) * 100}%` }}>{mg.toLocaleString("de-DE")} mg</span>)}
          <span className={styles.now} style={{ left: `${across(now.at) * 100}%`, bottom: `${up(now.usual) * 100}%` }} />
        </div>
        <div className={styles.hours} aria-hidden="true">
          {hours.map((at) => <span key={at} style={{ left: `${across(at) * 100}%` }}>{clock(at)}</span>)}
          <span className={styles.last}>{clock(end)}</span>
        </div>
      </Card>
    </Section>
  );
}
