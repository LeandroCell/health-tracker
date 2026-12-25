import { names, valueText } from "../heute/texte";
import type { MetricName } from "../heute/rechnen";
import type { Curtain } from "../schlaf/nordlicht";
import { type ImportMetric, type ImportNight, type ImportValue, TIME_ZONE } from "./rechnen";

/** Reihenfolge und Namen wie auf „Heute“. */
export const shown: { metric: ImportMetric; name: MetricName }[] = [
  { metric: "sleep_minutes", name: "sleep" }, { metric: "resting_hr", name: "pulse" }, { metric: "hrv_sdnn", name: "hrv" }, { metric: "steps", name: "steps" },
];

/** Fünf Tage, verteilt über den ganzen Zeitraum, an denen möglichst alle Messwerte da sind. */
export function compareDays(values: ImportValue[]) {
  const days = Map.groupBy(values, ({ day }) => day);
  const most = Math.max(...[...days.values()].map((list) => list.length));
  const full = [...days].filter(([, list]) => list.length === most);
  const count = Math.min(5, full.length);
  return Array.from({ length: count }, (_, index) => full[Math.floor(((index + 0.5) * full.length) / count)]!).map(([day, list]) => ({
    day,
    text: shown.flatMap(({ metric, name }) => list.filter((value) => value.metric === metric).map(({ value }) => `${names[name]} ${valueText(name, value)}`)).join(", "),
  }));
}

const MINUTE = 60_000;
const DAY = 24 * 60;
/** Mehr Strahlen nebeneinander kann kein Handy zeigen. Bei vielen Jahren teilen sich dann mehrere Nächte einen. */
const MOST = 700;

/** Alle Nächte der Datei als Nordlicht, von der ersten bis zur letzten. */
export function curtainOf(nights: ImportNight[]): Curtain | null {
  if (!nights.length) return null;
  const format = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const list = nights.map(({ day, segments }) => {
    const [hours, minutes] = format.format(Date.parse(segments[0]!.start)).split(":").map(Number) as [number, number];
    const first = Date.parse(segments[0]!.start);
    let [end, code] = [0, ""];
    for (const { start, end: stop, phase } of segments) {
      const [from, to] = [start, stop].map((time) => Math.round((Date.parse(time) - first) / MINUTE)) as [number, number];
      if (to <= end) continue;
      code += (from > end ? `-${from - end}` : "") + phase[0] + (to - Math.max(from, end));
      end = to;
    }
    // Der Abend beginnt um 18 Uhr.
    const bed = (hours * 60 + minutes - 18 * 60 + DAY) % DAY;
    return { place: Date.parse(day) / MINUTE / DAY, bed, rise: bed + end, code };
  });
  // Mittagsschlaf und einzelne Ausreißer dürfen das Bild nicht zusammendrücken.
  const at = (values: number[], share: number) => values.sort((a, b) => a - b)[Math.floor((values.length - 1) * share)]!;
  const top = at(list.map(({ bed }) => bed), 0.04) - 45;
  const [begin, days] = [list[0]!.place, list.at(-1)!.place - list[0]!.place + 1];
  const together = Math.ceil(days / MOST);
  return {
    slots: Math.ceil(days / together),
    height: at(list.map(({ rise }) => rise), 0.9) + 60 - top,
    rays: list.map(({ place, bed, code }) => ({ slot: Math.floor((place - begin) / together), from: bed - top, code })),
  };
}
