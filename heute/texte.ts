/** Was die Heute-Ansicht in Worten sagt. Keine Diagnosen und keine Ratschläge, nur der Vergleich mit sonst. */
import { formatValue } from "../diagramme/werte";
import { type Judged, type MetricName, NEEDED, type Reading, rated, shiftDay } from "./rechnen";

export const names: Record<MetricName, string> = { sleep: "Schlaf", pulse: "Ruhepuls", hrv: "HRV", steps: "Schritte" };

const phrases = {
  sleep: { 1: "länger geschlafen", [-1]: "kürzer geschlafen" },
  pulse: { 1: "ruhigerer Puls", [-1]: "schnellerer Puls" },
  hrv: { 1: "höhere HRV", [-1]: "niedrigere HRV" },
} as const;

// Die Tage stehen schon fest, eine Zeitzone würde sie nur verschieben.
const inUtc = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("de-DE", { ...options, timeZone: "UTC" });
  return (day: string) => format.format(new Date(`${day}T00:00:00Z`));
};
const weekday = inUtc({ weekday: "long" });
const date = inUtc({ day: "numeric", month: "long" });
const dateWithYear = inUtc({ day: "numeric", month: "long", year: "numeric" });

export const shortWeekday = inUtc({ weekday: "short" });
export const dateOf = (day: string, today: string) => (day.slice(0, 4) === today.slice(0, 4) || day > shiftDay(today, -60) ? date(day) : dateWithYear(day));

export function dayName(day: string, today: string): string {
  if (day === today) return "Heute";
  if (day === shiftDay(today, -1)) return "Gestern";
  return day > shiftDay(today, -7) ? weekday(day) : dateOf(day, today);
}

const list = (words: string[]) => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(", ")} und ${words.at(-1)}`);
const sentence = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}.`;

/** Der Grund für die Stufe, oder warum es gerade keine gibt. */
export function headline(judged: Judged, today: string): string {
  const { recovery, day } = judged;
  switch (recovery.state) {
    case "old":
      if (day === shiftDay(today, -2)) return "Die Werte von gestern sind noch nicht da.";
      return `Die letzten Werte sind ${day > shiftDay(today, -7) ? "von" : "vom"} ${dayName(day, today)}.`;
    case "collecting": {
      const missing = NEEDED - recovery.days;
      if (missing === 0) return `Alle ${NEEDED} Tage sind da. Mit dem nächsten kommt deine erste Erholung.`;
      return `Noch ${missing} ${missing === 1 ? "Tag" : "Tage"}, dann kennt die App deinen Schnitt.`;
    }
    case "tooFew":
      return `Für eine Bewertung fehlen ${list(rated.filter((name) => judged[name].value === null).map((name) => names[name]))}.`;
    case "rated": {
      const say = (effect: 1 | -1) => rated.filter((name) => judged[name].effect === effect).map((name) => phrases[name][effect]).join(", ");
      const [first, second] = recovery.level === "low" ? [say(-1), say(1)] : [say(1), say(-1)];
      const reason = sentence([first, second].filter(Boolean).join(", aber ") || "alles im gewohnten Bereich");
      const left = rated.find((name) => judged[name].value === null || !judged[name].usual);
      if (!left) return reason;
      return `${reason} ${names[left]} ${judged[left].value === null ? "fehlt" : "ist noch zu neu"} und zählt nicht mit.`;
    }
  }
}

const number = (value: number) => Math.round(value).toLocaleString("de-DE");

export function valueText(name: MetricName, value: number): string {
  if (name !== "sleep") return number(value);
  const minutes = Math.round(value);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Abstand zum Schnitt. `null`, solange es nichts zu vergleichen gibt. */
export function changeText(name: MetricName, { value, usual, effect }: Reading): string | null {
  if (value === null || !usual) return null;
  if (effect === 0) return "Wie sonst";
  const change = value - usual.average;
  const size = Math.abs(change);
  const amount = name === "sleep" ? formatValue(size, "duration").replace(" 0 Min.", "") : number(name === "steps" ? Math.round(size / 100) * 100 : size);
  return `${amount} ${change > 0 ? "mehr" : "weniger"}`;
}

/** Die Überschrift des Hinweises. Er erscheint nur für heute und gestern. */
export const unusualTitle = (count: number, day: string, today: string) =>
  `${dayName(day, today)} ${day === today ? "sind" : "waren"} ${count === 2 ? "zwei" : "drei"} Werte ungewöhnlich`;

export const rangeText = (name: MetricName, { average, limit }: NonNullable<Reading["usual"]>) =>
  `Sonst ${valueText(name, average - limit)} bis ${valueText(name, average + limit)}`;
