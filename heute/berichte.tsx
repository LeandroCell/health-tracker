import "server-only";
import Link from "next/link";
import { Suspense } from "react";
import { localDay } from "../diagramme/zeitraum";
import { TodayHabits, type loadHabits } from "../gewohnheiten/heute";
import { explain } from "../konto/fehler";
import { getAuthClient } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import type { PhaseNight } from "../schlaf/phasen";
import { getPhasesIn } from "../schlaf/werte";
import { Actions, ButtonLink, Empty, List, Loading, Notice, Rating, Row, Section, Skeleton } from "../ui/bausteine";
import { type DiaryRow, type Moment, type Part, type ReportRow, clockText, diaryOf, diaryRows, momentOf } from "./bericht";
import styles from "./bericht.module.css";
import { Skyline } from "./himmel";
import { type NightLine, horizonOf } from "./horizont";
import { judge, read, shiftDay } from "./rechnen";
import { changeText, dayName, headline, valueText } from "./texte";
import { getValues } from "./werte";

const TIME_ZONE = "Europe/Berlin";
const COLUMNS = "occurred_at, time_zone, mood, energy, stress, caffeine_mg, alcohol_drinks, breathing_minutes, meditation_minutes";
type Habits = ReturnType<typeof loadHabits>;

export const currentMoment = () => momentOf(new Date(), TIME_ZONE);

/** Die Tagebucheinträge eines Tages. Weil jeder Eintrag seine Zeitzone hat, reicht die Suche etwas weiter. */
async function getDiary(day: string) {
  const supabase = await getAuthClient();
  const { data, error } = await answerInTime(Promise.resolve(
    supabase.from("entries").select(COLUMNS).gte("occurred_at", `${shiftDay(day, -1)}T10:00:00Z`).lte("occurred_at", `${shiftDay(day, 1)}T12:00:00Z`).order("occurred_at", { ascending: false }).limit(500),
  ));
  if (error) throw new Error(`Einträge nicht lesbar: ${error.code}`);
  return diaryOf(data as DiaryRow[], day);
}
/** Eine Störung im Tagebuch darf den Rest des Berichts nicht mitreißen. */
const loadDiary = (day: string) => getDiary(day).catch((error: unknown) => explain("Rückblick", error));

const getNight = async (day: string) => (await getPhasesIn({ view: "tag", day })).get(day) ?? null;
/** Eine Nacht zählt ab 18 Uhr am Vorabend, der Horizont ab Mitternacht. */
const lineOf = (night: PhaseNight | null): NightLine | null => night && { from: night.bed - 360, to: night.rise - 360, steps: night.steps };

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Die Nacht in Worten: große Zahl und Vergleich mit sonst. */
async function morningOf({ day, now }: Moment, small = false) {
  const [values, night] = await Promise.all([getValues(), getNight(day)]);
  const reading = read("sleep", values.sleep, day);
  const change = changeText("sleep", reading);
  const compared = change && (reading.effect ? `${change} als sonst` : "wie sonst");
  return {
    values, night,
    horizon: horizonOf({ part: "morning", now, night: lineOf(night), events: [], small }),
    slept: reading.value === null ? null : valueText("sleep", reading.value),
    text: reading.value === null ? "Die letzte Nacht ist noch nicht da." : compared ? `geschlafen, ${compared}` : "geschlafen",
    label: night ? `Nacht von ${night.asleep} bis ${night.awake} Uhr` : "Sonnenaufgang",
  };
}

/** Der Tag bis jetzt. Die Zeit seit dem Aufwachen gibt es nur mit einer gemessenen Nacht. */
async function eveningOf({ day, now }: Moment, small = false) {
  const [diary, night] = await Promise.all([loadDiary(day), getNight(day)]);
  const known = diary && !("error" in diary) ? diary : null;
  const line = lineOf(night);
  const awake = line && now > line.to ? now - line.to : null;
  const entries = known ? plural(known.count, "Eintrag", "Einträge") : null;
  return {
    diary, night, entries,
    horizon: horizonOf({ part: "evening", now, night: line, events: known?.events ?? [], small }),
    awake: awake === null ? null : valueText("sleep", awake),
    text: awake === null ? entries ? `${entries} im Tagebuch` : "Noch kein Eintrag" : `wach, seit ${clockText(line!.to)} Uhr`,
    label: ["Die Sonne auf ihrem Weg durch den Tag", entries && `darauf ${entries}`].filter(Boolean).join(", "),
  };
}

const Big = ({ value, unit, text }: { value: string; unit?: string; text: string }) => (
  <><p className={styles.big} data-word={!unit || undefined}>{value}{unit && <small>{unit}</small>}</p><p className={styles.text}>{text}</p></>
);

/** Die Karte oben auf „Heute“, morgens und abends. */
async function CardWords({ moment, habits: loading }: { moment: Moment & { part: Part }; habits: Habits }) {
  if (moment.part === "morning") {
    const { horizon, slept, text, label } = await morningOf(moment, true);
    return <Skyline part="morning" horizon={horizon} label={label} small><p className={styles.kind}>Morgenbericht</p><p className={styles.lead}>{slept ? `${slept} Std. geschlafen` : "Guten Morgen"}</p><p className={styles.text}>{slept ? text.replace(/^geschlafen(, )?/, "").replace(/^./, (first) => first.toUpperCase()) : text}</p></Skyline>;
  }
  const [{ horizon, awake, entries, diary, label }, habits] = await Promise.all([eveningOf(moment, true), loading]);
  const checked = "error" in habits ? 0 : habits.filter(({ archived, days }) => !archived && days.includes(moment.day)).length;
  const done = [entries, checked > 0 && plural(checked, "Haken", "Haken")].filter(Boolean).join(", ");
  const failed = diary && "error" in diary;
  return <Skyline part="evening" horizon={horizon} label={label} small><p className={styles.kind}>Rückblick</p><p className={styles.lead}>{awake ? `${awake} Std. wach` : "Dein Tag"}</p><p className={styles.text}>{done || (failed ? "Ansehen, was heute war" : "Noch kein Eintrag. Wie war dein Tag?")}</p></Skyline>;
}

export function ReportCard({ moment, habits }: { moment: Moment; habits: Habits }) {
  const { part } = moment;
  if (!part) return null;
  return (
    <Link className={styles.card} href={part === "morning" ? "/morgen" : "/abend"}>
      <Suspense fallback={<div className={styles.waiting} />}><CardWords moment={{ ...moment, part }} habits={habits} /></Suspense>
    </Link>
  );
}

const Rows = ({ rows }: { rows: ReportRow[] }) => <>{rows.map((row) => <Row key={row.name} {...row} />)}</>;

/** Was an einem vergangenen Tag abgehakt wurde. */
async function PastHabits({ loading, day }: { loading: Habits; day: string }) {
  const habits = await loading;
  if ("error" in habits) return null;
  const names = habits.filter(({ days }) => days.includes(day)).map(({ name }) => name);
  return names.length ? <Row name="Gewohnheiten" detail={names.join(", ")} value={`${names.length} abgehakt`} badge={{ icon: "check", color: "#1f7a4d" }} /> : null;
}

const Waiting = () => <Loading><Skeleton height={420} /></Loading>;
const DiaryProblem = () => <Notice tone="low">Dein Tagebuch lässt sich gerade nicht laden.</Notice>;

async function Morning({ habits }: { habits: Habits }) {
  // Der Bericht gilt immer für heute, auch wenn ihn jemand kurz nach Mitternacht öffnet.
  const now = new Date();
  const day = localDay(now, TIME_ZONE);
  const current = momentOf(now, TIME_ZONE);
  const moment = { ...current, day, now: current.day === day ? current.now : current.now - 24 * 60 };
  const yesterday = shiftDay(day, -1);
  const [{ values, night, horizon, slept, text, label }, diary, checked] = await Promise.all([morningOf(moment), loadDiary(yesterday), habits]);
  const judged = judge(values, day);
  const steps = values.steps.find((entry) => entry.day === yesterday);
  const failed = diary && "error" in diary;
  const some = steps || (diary && !failed) || (!("error" in checked) && checked.some(({ days }) => days.includes(yesterday)));
  const { deep, rem, core } = night?.minutes ?? { deep: 0, rem: 0, core: 0 };
  return (
    <>
      <Skyline part="morning" horizon={horizon} label={label}><Big value={slept ?? "Guten Morgen"} unit={slept ? "Std." : undefined} text={text} /></Skyline>
      {(judged?.recovery.state === "rated" || deep + rem + core > 0) && (
        <Section title="Letzte Nacht">
          <List>
            {judged?.recovery.state === "rated" && <Row name="Erholung" detail={headline(judged, day)} value={<Rating level={judged.recovery.level} />} badge={{ icon: "heart", color: "#d7263d" }} />}
            {deep + rem + core > 0 && <Row name="Phasen" detail={`Tief ${valueText("sleep", deep)}, REM ${valueText("sleep", rem)}, Kern ${valueText("sleep", core)}`} href={`/trends/schlaf?ansicht=tag&tag=${day}`} badge={{ icon: "moon", color: "#5856d6" }} />}
          </List>
        </Section>
      )}
      {(some || failed) && (
        <Section title="Gestern">
          {failed && <DiaryProblem />}
          {some && (
            <List>
              {steps && <Row name="Schritte" value={valueText("steps", steps.value)} badge={{ icon: "steps", color: "#1f7a4d" }} />}
              <PastHabits loading={habits} day={yesterday} />
              {diary && !failed && <Rows rows={diaryRows(diary)} />}
            </List>
          )}
        </Section>
      )}
      <TodayHabits loading={habits} />
    </>
  );
}

async function Evening({ habits }: { habits: Habits }) {
  const moment = currentMoment();
  const today = localDay(new Date(), TIME_ZONE);
  const [{ diary, horizon, awake, text, label }, checked] = await Promise.all([eveningOf(moment), habits]);
  const past = moment.day !== today;
  const known = diary && !("error" in diary) ? diary : null;
  const pastChecks = past && !("error" in checked) && checked.some(({ days }) => days.includes(moment.day));
  const rows = known ? diaryRows(known) : [];
  const more = <Actions><ButtonLink look={known ? "secondary" : "primary"} icon="plus" href="/tagebuch">Eintrag hinzufügen</ButtonLink></Actions>;
  return (
    <>
      <Skyline part="evening" horizon={horizon} label={label}><Big value={awake ?? "Dein Tag"} unit={awake ? "Std." : undefined} text={text} /></Skyline>
      <Section title={dayName(moment.day, today)} footnote={past && "Seit Mitternacht zählt ein neuer Eintrag zum neuen Tag. Gehört er noch zu gestern, stell im Eintrag die Uhrzeit zurück."}>
        {diary && "error" in diary && <DiaryProblem />}
        {(rows.length > 0 || pastChecks) && <List><Rows rows={rows} /><PastHabits loading={past ? habits : Promise.resolve([])} day={moment.day} /></List>}
        {!diary && <Empty icon="book" title="Noch kein Eintrag" action={more}>Stimmung, Energie und Stress sind in wenigen Sekunden eingetragen.</Empty>}
        {known && rows.length === 0 && <p className={styles.plain}>{plural(known.count, "Eintrag", "Einträge")}, ohne Stimmung oder Zahlen.</p>}
        {diary && more}
      </Section>
      {!past && <TodayHabits loading={habits} />}
    </>
  );
}

export const MorningReport = ({ habits }: { habits: Habits }) => <Suspense fallback={<Waiting />}><Morning habits={habits} /></Suspense>;
export const EveningReport = ({ habits }: { habits: Habits }) => <Suspense fallback={<Waiting />}><Evening habits={habits} /></Suspense>;
