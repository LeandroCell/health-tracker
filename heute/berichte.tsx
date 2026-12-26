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
import { type Diary, type DiaryRow, MIDNIGHT, type Moment, type Part, type ReportRow, diaryOf, diaryRows, isNight, momentOf } from "./bericht";
import styles from "./bericht.module.css";
import { Skyline } from "./himmel";
import { type NightLine, horizonOf } from "./horizont";
import { judge, read, shiftDay } from "./rechnen";
import { changeText, dayName, headline, valueText } from "./texte";
import { getValues } from "./werte";

const TIME_ZONE = "Europe/Berlin";
const EVENING = 6 * 60;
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

/** Auch ohne Phasen bleibt der Bericht brauchbar. */
const loadNight = (day: string) => getPhasesIn({ view: "tag", day }).then((nights) => nights.get(day) ?? null, (error: unknown) => explain("Schlafphasen", error));
/** Trennt Werte von einer Störung. */
const split = <T extends object>(loaded: T | { error: string } | null) => (loaded && "error" in loaded ? { failed: true, known: null } : { failed: false, known: loaded as T | null });
/** Eine Nacht zählt ab 18 Uhr am Vorabend, der Horizont ab Mitternacht. */
const lineOf = (night: PhaseNight | null): NightLine | null => night && { from: night.bed - EVENING, to: night.rise - EVENING, steps: night.steps };

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Die Nacht in Worten: große Zahl und Vergleich mit sonst. */
async function morningOf({ day, now }: Moment, small = false) {
  const [values, loaded] = await Promise.all([getValues(), loadNight(day)]);
  const { known: night, failed } = split(loaded);
  const reading = read("sleep", values.sleep, day);
  const change = changeText("sleep", reading);
  return {
    values, night, failed,
    horizon: horizonOf({ part: "morning", now, night: lineOf(night), events: [], small }),
    slept: reading.value === null ? null : valueText("sleep", reading.value),
    compared: change && (reading.effect ? `${change} als sonst` : "Wie sonst"),
    label: night ? `Nacht von ${night.asleep} bis ${night.awake} Uhr` : "Sonnenaufgang",
  };
}
const MISSING = "Die letzte Nacht ist noch nicht da.";

/** Der Tag bis jetzt. Wann er begann, steht nur nach einer gemessenen Nacht da. */
async function eveningOf({ day, now }: Moment, small = false) {
  const [loadedDiary, loadedNight] = await Promise.all([loadDiary(day), loadNight(day)]);
  const diary = split(loadedDiary);
  const { known, failed } = split(loadedNight);
  const night = known && isNight(known) ? known : null;
  // Aus Zeitpunkten gerechnet, das stimmt auch auf Reisen und bei Zeitumstellung. Nach Mitternacht kann schon wieder Schlaf dazwischen liegen.
  const minutes = night && now < MIDNIGHT ? Math.round((Date.now() - night.woke) / 60_000) : 0;
  const entries = diary.known && plural(diary.known.count, "Eintrag", "Einträge");
  return {
    diary, failed, entries, woke: night?.awake ?? null,
    horizon: horizonOf({ part: "evening", now, night: lineOf(night), events: diary.known?.events ?? [], small }),
    since: minutes > 0 ? valueText("sleep", minutes) : null,
    label: ["Die Sonne auf ihrem Weg durch den Tag", entries && `darauf ${entries}`].filter(Boolean).join(", "),
  };
}

const Big = ({ value, unit, text }: { value: string; unit?: string; text: string | null }) => (
  <><p className={styles.big} data-word={!unit || undefined}>{value}{unit && <small>{unit}</small>}</p>{text && <p className={styles.text}>{text}</p>}</>
);

const kinds = { morning: "Morgenbericht", evening: "Rückblick" } as const;

/** Die Karte oben auf „Heute“, morgens und abends. */
async function Card({ moment, habits: loading }: { moment: Moment & { part: Part }; habits: Habits }) {
  const { part, day } = moment;
  const words = (lead: string, text: string | null) => <><p className={styles.kind}>{kinds[part]}</p><p className={styles.lead}>{lead}</p>{text && <p className={styles.text}>{text}</p>}</>;
  if (part === "morning") {
    const { horizon, slept, compared, label } = await morningOf(moment, true);
    return <Skyline part={part} horizon={horizon} label={label} small>{slept ? words(`${slept} Std. geschlafen`, compared) : words("Guten Morgen", MISSING)}</Skyline>;
  }
  const [{ horizon, woke, entries, diary, label }, habits] = await Promise.all([eveningOf(moment, true), loading]);
  const checked = "error" in habits ? 0 : habits.filter(({ archived, days }) => !archived && days.includes(day)).length;
  const done = [entries, checked > 0 && plural(checked, "Haken", "Haken")].filter(Boolean).join(", ");
  return <Skyline part={part} horizon={horizon} label={label} small>{words(woke ? `Dein Tag seit ${woke} Uhr` : "Dein Tag", done || (diary.failed ? null : "Noch kein Eintrag. Wie war dein Tag?"))}</Skyline>;
}

export function ReportCard({ moment, habits }: { moment: Moment; habits: Habits }) {
  const { part } = moment;
  if (!part) return null;
  return (
    <Link className={styles.card} href={part === "morning" ? "/morgen" : "/abend"}>
      <Suspense fallback={<div className={styles.sky} data-part={part} data-small><div className={styles.words}><p className={styles.kind}>{kinds[part]}</p></div></div>}>
        <Card moment={{ ...moment, part }} habits={habits} />
      </Suspense>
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
const Problem = ({ what }: { what: string }) => <Notice tone="low">{what} sich gerade nicht laden.</Notice>;
const PHASES = "Deine Schlafphasen lassen";
const DIARY = "Dein Tagebuch lässt";

/** Was im Tagebuch steht. Ein Eintrag nur mit Notiz oder eigenen Feldern bekommt einen Satz statt Zeilen. */
const OnlyNotes = ({ diary }: { diary: Diary }) => <p className={styles.plain}>{plural(diary.count, "Eintrag", "Einträge")}. Notizen und eigene Felder stehen im Tagebuch.</p>;

async function Morning({ habits }: { habits: Habits }) {
  // Der Bericht gilt immer für heute, auch wenn ihn jemand kurz nach Mitternacht öffnet.
  const now = new Date();
  const day = localDay(now, TIME_ZONE);
  const current = momentOf(now, TIME_ZONE);
  const moment = { ...current, day, now: current.day === day ? current.now : current.now - 24 * 60 };
  const yesterday = shiftDay(day, -1);
  const [{ values, night, failed, horizon, slept, compared, label }, loaded, checked] = await Promise.all([morningOf(moment), loadDiary(yesterday), habits]);
  const diary = split(loaded);
  // Solange die neue Nacht fehlt, gehört die neueste Erholung noch zu gestern.
  const judged = judge(values, day);
  const rated = judged?.day === day && judged.recovery.state === "rated" ? { level: judged.recovery.level, reason: headline(judged, day) } : null;
  const steps = values.steps.find((entry) => entry.day === yesterday);
  const rows = diary.known ? diaryRows(diary.known) : [];
  const listed = steps || rows.length > 0 || (!("error" in checked) && checked.some(({ days }) => days.includes(yesterday)));
  const { deep, rem, core } = night?.minutes ?? { deep: 0, rem: 0, core: 0 };
  const phases = deep + rem + core > 0;
  return (
    <>
      <Skyline part="morning" horizon={horizon} label={label}>
        <Big value={slept ?? "Guten Morgen"} unit={slept ? "Std." : undefined} text={slept ? ["geschlafen", compared?.replace("Wie", "wie")].filter(Boolean).join(", ") : MISSING} />
      </Skyline>
      {failed && <Problem what={PHASES} />}
      {(rated || phases) && (
        <Section title="Letzte Nacht">
          <List>
            {rated && <Row name="Erholung" detail={rated.reason} value={<Rating level={rated.level} />} badge={{ icon: "heart", color: "#d7263d" }} />}
            {phases && <Row name="Phasen" detail={`Tief ${valueText("sleep", deep)}, REM ${valueText("sleep", rem)}, Kern ${valueText("sleep", core)}`} href={`/trends/schlaf?ansicht=tag&tag=${day}`} badge={{ icon: "moon", color: "#5856d6" }} />}
          </List>
        </Section>
      )}
      {(listed || diary.known || diary.failed) && (
        <Section title="Gestern">
          {diary.failed && <Problem what={DIARY} />}
          {listed && (
            <List>
              {steps && <Row name="Schritte" value={valueText("steps", steps.value)} badge={{ icon: "steps", color: "#1f7a4d" }} />}
              <PastHabits loading={habits} day={yesterday} />
              <Rows rows={rows} />
            </List>
          )}
          {diary.known && rows.length === 0 && <OnlyNotes diary={diary.known} />}
        </Section>
      )}
      <TodayHabits loading={habits} />
    </>
  );
}

async function Evening({ habits }: { habits: Habits }) {
  const moment = currentMoment();
  const today = localDay(new Date(), TIME_ZONE);
  const [{ diary, failed, horizon, since, woke, entries, label }, checked] = await Promise.all([eveningOf(moment), habits]);
  const past = moment.day !== today;
  const pastChecks = past && !("error" in checked) && checked.some(({ days }) => days.includes(moment.day));
  const rows = diary.known ? diaryRows(diary.known) : [];
  const empty = !diary.known && !diary.failed;
  const more = <Actions><ButtonLink look={empty ? "primary" : "secondary"} icon="plus" href="/tagebuch">Eintrag hinzufügen</ButtonLink></Actions>;
  const text = since ? `seit dem Aufwachen um ${woke} Uhr` : woke ? `Aufgewacht um ${woke} Uhr` : entries ? `${entries} im Tagebuch` : diary.failed ? null : "Noch kein Eintrag";
  return (
    <>
      <Skyline part="evening" horizon={horizon} label={label}><Big value={since ?? "Dein Tag"} unit={since ? "Std." : undefined} text={text} /></Skyline>
      {failed && <Problem what={PHASES} />}
      <Section title={dayName(moment.day, today)} footnote={past && "Seit Mitternacht zählt ein neuer Eintrag zum neuen Tag. Gehört er noch zu gestern, stell im Eintrag die Uhrzeit zurück."}>
        {diary.failed && <Problem what={DIARY} />}
        {(rows.length > 0 || pastChecks) && <List><Rows rows={rows} /><PastHabits loading={past ? habits : Promise.resolve([])} day={moment.day} /></List>}
        {empty && <Empty icon="book" title="Noch kein Eintrag" action={more}>Stimmung, Energie und Stress sind in wenigen Sekunden eingetragen.</Empty>}
        {diary.known && rows.length === 0 && <OnlyNotes diary={diary.known} />}
        {!empty && more}
      </Section>
      {!past && <TodayHabits loading={habits} />}
    </>
  );
}

export const MorningReport = ({ habits }: { habits: Habits }) => <Suspense fallback={<Waiting />}><Morning habits={habits} /></Suspense>;
export const EveningReport = ({ habits }: { habits: Habits }) => <Suspense fallback={<Waiting />}><Evening habits={habits} /></Suspense>;
