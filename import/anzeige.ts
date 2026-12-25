import { names, valueText } from "../heute/texte";
import type { MetricName } from "../heute/rechnen";
import type { ImportMetric, ImportValue } from "./rechnen";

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
