import { type Exercise, exerciseOf } from "./uebungen";

/** Eine Übung im Plan. Bei `timed` sind `from` und `to` Sekunden, `rest` immer. */
export type PlanItem = { exercise: string; sets: number; from: number; to: number; rest: number;
  /** Ausdauer zum Schluss, wenn das Ziel Abnehmen ist. Zählt nicht zur Kraft. */
  finish?: true };
export type Day = { name: string; weekday: string; items: PlanItem[] };
export type Program = { key: string; name: string; place: string; about: string; progress: string; days: Day[] };

const i = (exercise: string, sets: number, from: number, to: number, rest: number): PlanItem => ({ exercise, sets, from, to, rest });
const once = (exercise: string, seconds: number) => i(exercise, 1, seconds, seconds, 0);

export const programs: Program[] = [
  {
    key: "gym", name: "Gym", place: "Im Studio",
    about: "Zwei Tage für oben, zwei für unten, immer im Wechsel.",
    progress: "Schaffst du in jedem Satz die obere Zahl, nimm beim nächsten Mal etwas mehr Gewicht und fang wieder bei der unteren an.",
    days: [
      { name: "Oberkörper A", weekday: "Montag", items: [
        once("rudergeraet", 300), once("armkreisen", 45),
        i("bankdruecken", 4, 6, 8, 150), i("klimmzuege", 4, 6, 10, 150), i("schulterdruecken", 3, 8, 10, 120), i("rudern-kabel", 3, 8, 12, 105),
        i("fliegende-kabel", 3, 12, 15, 75), i("seitheben", 3, 12, 15, 75), i("curls-langhantel", 3, 8, 12, 75), i("trizepsdruecken", 3, 10, 12, 75),
        once("dehnen-brust", 45), once("dehnen-ruecken", 60),
      ] },
      { name: "Unterkörper A", weekday: "Dienstag", items: [
        once("fahrrad", 300), once("hueftkreisen", 30),
        i("kniebeuge", 4, 6, 8, 180), i("rumaenisches-kreuzheben", 3, 8, 10, 150), i("beinpresse", 3, 10, 12, 120), i("beinbeuger", 3, 10, 12, 90),
        i("adduktion", 3, 12, 15, 75), i("wadenheben-stehend", 4, 10, 15, 75), i("beinheben-haengend", 3, 8, 15, 75), i("unterarmstuetz", 3, 40, 60, 60),
        once("dehnen-huefte", 45), once("dehnen-hinten", 45),
      ] },
      { name: "Oberkörper B", weekday: "Donnerstag", items: [
        once("rudergeraet", 300), once("armkreisen", 45),
        i("schraegbankdruecken", 4, 8, 10, 120), i("rudern-langhantel", 4, 8, 10, 120), i("dips", 3, 8, 12, 120), i("latzug", 3, 10, 12, 105),
        i("face-pull", 3, 12, 15, 75), i("seitheben-kabel", 3, 12, 15, 60), i("hammercurls", 3, 10, 12, 75), i("trizeps-ueber-kopf", 3, 10, 12, 75), i("shrugs", 3, 10, 12, 75),
        once("dehnen-brust", 45), once("dehnen-ruecken", 60),
      ] },
      { name: "Unterkörper B", weekday: "Freitag", items: [
        once("fahrrad", 300), once("hueftkreisen", 30),
        i("kreuzheben", 3, 5, 6, 180), i("bulgarische-kniebeuge", 3, 8, 10, 120), i("hueftstossen", 3, 8, 12, 120), i("beinstrecker", 3, 12, 15, 75),
        i("abduktion", 3, 12, 15, 75), i("wadenheben-sitzend", 4, 12, 20, 60), i("kabelcrunch", 3, 10, 15, 75), i("seitstuetz", 3, 30, 45, 45), i("farmers-walk", 3, 30, 45, 90),
        once("dehnen-huefte", 45), once("dehnen-innen", 60),
      ] },
    ],
  },
  {
    key: "zuhause", name: "Zuhause", place: "Nur dein Körper",
    about: "Vier Trainings im Wechsel, ohne Geräte. Kein Stuhl, kein Band, keine Stange, nur Platz auf dem Boden.",
    progress: "Schaffst du in jedem Satz die obere Zahl, nimm die schwerere Variante. Sie steht bei der Übung. Gibt es keine, senke langsamer ab.",
    days: [
      { name: "Drücken und Bauch", weekday: "Montag", items: [
        once("hampelmann", 60), once("armkreisen", 45), once("raupe", 45),
        i("liegestuetze", 4, 8, 15, 90), i("pike-liegestuetze", 4, 6, 12, 90), i("breite-liegestuetze", 3, 8, 15, 75), i("enge-liegestuetze", 3, 6, 12, 75),
        i("trizeps-boden", 3, 6, 12, 75), i("beinheben-liegend", 3, 10, 15, 60), i("fahrrad-crunch", 3, 20, 30, 60), i("unterarmstuetz", 3, 40, 75, 45),
        once("dehnen-brust", 45), once("dehnen-ruecken", 60),
      ] },
      { name: "Beine und Gesäß", weekday: "Dienstag", items: [
        once("hampelmann", 60), once("knieheben", 45), once("hueftkreisen", 30),
        i("luftkniebeuge", 4, 15, 25, 75), i("ausfallschritt-zurueck", 4, 10, 15, 75), i("glute-bridge-einbeinig", 3, 10, 15, 60), i("brueckengang", 3, 8, 12, 75),
        i("kosakenhocke", 3, 6, 10, 75), i("standwaage", 3, 8, 12, 60), i("wadenheben-einbeinig", 4, 12, 20, 45), i("tiefe-halten", 3, 30, 60, 60),
        once("dehnen-huefte", 45), once("dehnen-hinten", 45), once("dehnen-innen", 60),
      ] },
      { name: "Rücken und Arme", weekday: "Donnerstag", items: [
        once("hampelmann", 60), once("armkreisen", 45), once("raupe", 45),
        i("superman-zug", 4, 10, 15, 60), i("ellenbogenrudern", 4, 10, 15, 60), i("schneeengel", 3, 8, 12, 60), i("ytw", 3, 6, 10, 60),
        i("bein-curls", 4, 8, 12, 60), i("fingerstuetz", 3, 12, 20, 45), i("umgekehrter-stuetz", 3, 25, 45, 60), i("seitstuetz", 3, 25, 45, 45),
        once("dehnen-brust", 45), once("dehnen-ruecken", 60),
      ] },
      { name: "Ganzer Körper", weekday: "Freitag", items: [
        once("hampelmann", 60), once("knieheben", 45), once("raupe", 45),
        i("burpees", 4, 8, 12, 90), i("sprungkniebeuge", 4, 10, 15, 75), i("hindu-liegestuetze", 3, 6, 12, 75), i("sumo-kniebeuge", 3, 15, 25, 60),
        i("baerengang", 3, 30, 45, 60), i("bergsteiger", 3, 30, 45, 45), i("russian-twist", 3, 12, 20, 45), i("hohlhalte", 3, 20, 40, 45),
        once("dehnen-huefte", 45), once("dehnen-hinten", 45), once("dehnen-ruecken", 60),
      ] },
    ],
  },
];

const sets = (items: PlanItem[]) => items.reduce((sum, item) => sum + item.sets, 0);
export type Part = { item: PlanItem; exercise: Exercise };

/** Der Tag in seinen drei Teilen. Unbekannte Übungen fallen weg. */
export function partsOf(items: PlanItem[]) {
  const parts = items.flatMap((item): Part[] => {
    const exercise = exerciseOf(item.exercise);
    return exercise ? [{ item, exercise }] : [];
  });
  const of = (group?: Exercise["group"]) => parts.filter(({ item, exercise }) => !item.finish && exercise.group === group);
  const work = of();
  return { warmup: of("warmup"), work, finish: parts.filter(({ item }) => item.finish), stretch: of("stretch"), sets: sets(work.map(({ item }) => item)) };
}

/** Vier Sekunden je Wiederholung, beide Seiten zählen. */
export const workOf = ({ exercise, from, to }: PlanItem) => {
  const known = exerciseOf(exercise);
  return ((from + to) / 2) * (known?.timed ? 1 : 4) * (known?.sides ? 2 : 1);
};

/** Dauer in Sekunden, mit einer Minute für den Wechsel. Grob geschätzt. */
export const secondsOf = (items: PlanItem[]) =>
  items.reduce((sum, item) => sum + item.sets * workOf(item) + (item.sets - 1) * item.rest + (exerciseOf(item.exercise)?.group ? 15 : 60), 0);
export const minutesOf = (items: PlanItem[]) => Math.round(secondsOf(items) / 300) * 5;

/** Zwei Tage in einem, von jedem die vier wichtigsten Übungen im Wechsel. Für alle, die nur ein- oder zweimal pro Woche trainieren. */
function fullBody(one: Day, two: Day, name: string): Day {
  const [a, b] = [partsOf(one.items), partsOf(two.items)];
  const parts = [...a.warmup, ...[0, 1, 2, 3].flatMap((index) => [a.work[index]!, b.work[index]!]), ...a.stretch, ...b.stretch];
  // Kommt eine Übung an beiden Tagen vor, reicht einmal.
  return { name, weekday: one.weekday, items: parts.filter(({ exercise }, index) => parts.findIndex((other) => other.exercise === exercise) === index).map(({ item }) => item) };
}

/** Alle Tage eines Programms, hinten die beiden für den ganzen Körper. Die Nummer steht in der Adresse. */
export const daysOf = ({ days }: Program): Day[] => [...days, fullBody(days[0]!, days[1]!, "Ganzer Körper A"), fullBody(days[2]!, days[3]!, "Ganzer Körper B")];

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** „4 × 6–8, Pause 2:30“ oder bei einem Satz nur „5 Min.“ */
export function amountText({ sets, from, to, rest }: PlanItem, { timed, sides }: Exercise) {
  const range = from === to ? `${from}` : `${from}–${to}`;
  const amount = !timed ? range : from === to && from % 60 === 0 ? `${from / 60} Min.` : `${range} Sek.`;
  return `${sets > 1 ? `${sets} × ` : ""}${amount}${sides ? " je Seite" : ""}${rest ? `, Pause ${clock(rest)}` : ""}`;
}

export const PATH = "/eintragen/training";
export const dayHref = (program: string, day: number) => `${PATH}?plan=${program}&tag=${day + 1}`;

export const startHref = (program: string, day: number) => `${PATH}/start?plan=${program}&tag=${day + 1}`;

/** Programm und Tag aus der Adresse. Was es nicht gibt, wird zum ersten. */
export function findDay(plan: string | null | undefined, tag: string | null | undefined) {
  const program = programs.find(({ key }) => key === plan) ?? programs[0]!;
  const day = Math.max(daysOf(program).findIndex((_, index) => String(index + 1) === tag), 0);
  return { program, day };
}

/** Wo eine Übung vorkommt. */
export const placesOf = (key: string) =>
  programs.flatMap((program) => program.days.flatMap(({ name, weekday, items }, day) => items.filter(({ exercise }) => exercise === key).map((item) => ({ program, day, name, weekday, item }))));
