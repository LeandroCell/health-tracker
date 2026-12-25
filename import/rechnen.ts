/** Macht aus den einzelnen Messungen Tageswerte, nach denselben Regeln wie der Kurzbefehl. */
import { localDay } from "../diagramme/zeitraum";
import type { SleepSegment } from "../empfang/pruefen";

export const TIME_ZONE = "Europe/Berlin";
export const metrics = ["steps", "resting_hr", "hrv_sdnn", "sleep_minutes"] as const;
export type ImportMetric = (typeof metrics)[number];
export type ImportValue = { day: string; metric: ImportMetric; value: number };
/** Alle Phasen einer Nacht, auch wach. `day` ist der Tag des Aufwachens. */
export type ImportNight = { day: string; segments: SleepSegment[] };
export type Found = {
  values: ImportValue[];
  /** Die älteste zuerst. */
  nights: ImportNight[];
  /** So viele Tage gibt es je Messwert. */
  days: Record<ImportMetric, number>;
  from: string;
  to: string;
  /** Geräte, deren Werte zählen, und Apps, deren Werte nicht zählen. */
  counted: string[];
  ignored: string[];
};

type Device = "watch" | "phone";
type Origin = { name: string; device?: Device };
type Sample = { start: number; end: number; value: number; origin: Origin; device?: Device };

const types: Record<string, ImportMetric> = {
  HKQuantityTypeIdentifierStepCount: "steps",
  HKQuantityTypeIdentifierRestingHeartRate: "resting_hr",
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: "hrv_sdnn",
  HKCategoryTypeIdentifierSleepAnalysis: "sleep_minutes",
};

type Phase = SleepSegment["phase"];
/** So heißen die Phasen im Export. Ältere Uhren kennen nur „Asleep“. „InBed“ fehlt, denn im Bett heißt nicht schlafen. */
const phaseOf: Record<string, Phase> = {
  Awake: "awake", AsleepCore: "core", AsleepDeep: "deep", AsleepREM: "rem", Asleep: "unspecified", AsleepUnspecified: "unspecified",
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const attribute = (attributes: string, name: string) => {
  const from = attributes.indexOf(` ${name}="`);
  return from < 0 ? "" : attributes.slice(from + name.length + 3, attributes.indexOf('"', from + name.length + 3));
};
const plain = (text: string) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, decimal, hex, name) =>
  decimal || hex ? String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex, 16)) : entities[name] ?? all);

/** „2026-01-15 08:00:00 +0100“ versteht nicht jeder Browser, mit „T“ und Doppelpunkt schon. */
const toTime = (text: string) => Date.parse(text.replace(/^(\S+) (\S+) ([+-]\d\d)(\d\d)$/, "$1T$2$3:$4"));

export function collect() {
  const samples: Record<ImportMetric, Sample[]> = { steps: [], resting_hr: [], hrv_sdnn: [], sleep_minutes: [] };
  const phases: (Sample & { phase: Phase })[] = [];
  const origins = new Map<string, Origin>();

  return {
    /** `attributes` ist der Text zwischen „<Record“ und „>“. */
    add(attributes: string) {
      const metric = types[attribute(attributes, "type")];
      if (!metric) return;
      const [start, end] = [toTime(attribute(attributes, "startDate")), toTime(attribute(attributes, "endDate"))];
      const text = attribute(attributes, "value");
      const phase = metric === "sleep_minutes" ? phaseOf[text.replace("HKCategoryValueSleepAnalysis", "")] : undefined;
      if (metric === "sleep_minutes" && !phase) return;
      const value = metric === "sleep_minutes" ? 1 : Number(text || NaN);
      if (!(end >= start) || !Number.isFinite(value)) return;

      const name = attribute(attributes, "sourceName");
      let origin = origins.get(name);
      if (!origin) origins.set(name, (origin = { name: plain(name) }));
      const hardware = attribute(attributes, "device");
      const device = /name:Apple.Watch|model:Watch/.test(hardware) ? "watch" : hardware.includes("iPhone") ? "phone" : undefined;
      // Das Gerät steht nicht bei jeder Messung. Dann gilt, was unter demselben Namen schon einmal stand.
      origin.device ??= device;
      const sample: Sample = { start, end, value, origin, device };
      if (phase) phases.push({ ...sample, phase });
      // Wach liegen ist kein Schlaf.
      if (phase !== "awake") samples[metric].push(sample);
    },

    /** `exported` sind die Angaben von „<ExportDate>“. Der Tag des Exports ist noch nicht vorbei und fehlt deshalb. */
    finish(exported: string): Found {
      const time = toTime(attribute(exported, "value"));
      const today = localDay(new Date(Number.isNaN(time) ? Date.now() : time), TIME_ZONE);
      const dayOf = createDays();
      const known = (metric: ImportMetric) => unique(samples[metric].filter(({ device, origin }) => device ?? origin.device));

      const sums = new Map<string, number>();
      for (const { start, value } of withoutOverlap(known("steps"))) sums.set(dayOf(start), (sums.get(dayOf(start)) ?? 0) + value);
      const results: Record<ImportMetric, Map<string, number>> = {
        steps: rounded(sums, 1),
        resting_hr: averages(known("resting_hr"), dayOf),
        hrv_sdnn: averages(known("hrv_sdnn"), dayOf),
        // Schlaf zählt zum Tag des Aufwachens, von 18 Uhr am Vorabend bis 18 Uhr.
        sleep_minutes: rounded(sleep(known("sleep_minutes"), (time) => dayOf(time + 6 * HOUR)), 1),
      };

      const values = metrics.flatMap((metric) =>
        // Unter 1 ist kein Messwert, sondern ein fehlender.
        [...results[metric]].filter(([day, value]) => day < today && value >= 1).map(([day, value]) => ({ day, metric, value })),
      ).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : metrics.indexOf(a.metric) - metrics.indexOf(b.metric)));
      const minutes = results.sleep_minutes;
      const nights = nightsFrom(phases.filter(({ device, origin }) => device ?? origin.device), (time) => dayOf(time + 6 * HOUR))
        .filter(({ day }) => day < today && minutes.get(day)! >= 1 && minutes.get(day)! <= 24 * 60);
      const names = (counts: boolean) => [...origins.values()].filter(({ device }) => !!device === counts).map(({ name }) => name);
      return {
        values,
        nights,
        days: Object.fromEntries(metrics.map((metric) => [metric, values.filter((value) => value.metric === metric).length])) as Found["days"],
        from: values[0]?.day ?? "",
        to: values.at(-1)?.day ?? "",
        counted: names(true),
        ignored: names(false),
      };
    },
  };
}

/** Der deutsche Tag zu einem Zeitpunkt. Er wechselt immer zur vollen Stunde, deshalb reicht eine Rechnung je Stunde. */
function createDays() {
  const days = new Map<number, string>();
  return (time: number) => {
    const hour = Math.floor(time / HOUR);
    let day = days.get(hour);
    if (!day) days.set(hour, (day = localDay(new Date(hour * HOUR), TIME_ZONE)));
    return day;
  };
}

/** Sortiert nach Beginn und lässt doppelt exportierte Messungen weg. */
function unique(list: Sample[]) {
  list.sort((a, b) => a.start - b.start || a.end - b.end || a.value - b.value || (a.origin.name < b.origin.name ? -1 : a.origin.name > b.origin.name ? 1 : 0));
  return list.filter((sample, index) => {
    const last = list[index - 1];
    return !last || sample.start !== last.start || sample.end !== last.end || sample.value !== last.value || sample.origin !== last.origin;
  });
}

/** Schritte der Uhr, dazu die des iPhones, wenn die Uhr mindestens 60 Sekunden davor und danach nichts gemessen hat. */
function withoutOverlap(list: Sample[]) {
  const isWatch = ({ device, origin }: Sample) => (device ?? origin.device) === "watch";
  const watch = list.filter(isWatch);
  const phone = list.filter((sample) => !isWatch(sample)).sort((a, b) => a.end - b.end);
  let [next, watchedUntil] = [0, -Infinity];
  const alone = phone.filter(({ start, end }) => {
    while (next < watch.length && watch[next]!.start < end + MINUTE) watchedUntil = Math.max(watchedUntil, watch[next++]!.end);
    return start - watchedUntil >= MINUTE;
  });
  return [...watch, ...alone];
}

/** Minuten je Tag. Überschneiden sich Phasen, zählt die Zeit einmal. */
function sleep(list: Sample[], dayOf: (time: number) => string) {
  const minutes = new Map<string, number>();
  let until = -Infinity;
  for (const { start, end } of list) {
    const from = Math.max(start, until);
    if (end <= from) continue;
    const day = dayOf(start);
    minutes.set(day, (minutes.get(day) ?? 0) + (end - from) / MINUTE);
    until = end;
  }
  return minutes;
}

/** Ordnet die Phasen nach Nächten. Beginnt dieselbe Phase zweimal zur selben Zeit, gilt die längere. */
function nightsFrom(list: (Sample & { phase: Phase })[], dayOf: (time: number) => string): ImportNight[] {
  const nights = new Map<string, ImportNight>();
  const seen = new Set<string>();
  for (const { start, end, phase } of list.toSorted((a, b) => a.start - b.start || b.end - a.end)) {
    const key = `${start} ${phase}`;
    if (end === start || seen.has(key)) continue;
    seen.add(key);
    const day = dayOf(start);
    const night = nights.get(day) ?? { day, segments: [] };
    nights.set(day, night);
    night.segments.push({ start: new Date(start).toISOString(), end: new Date(end).toISOString(), phase });
  }
  return [...nights.values()];
}

function averages(list: Sample[], dayOf: (time: number) => string) {
  const days = new Map<string, number[]>();
  for (const { start, value } of list) {
    const day = dayOf(start);
    const values = days.get(day);
    if (values) values.push(value);
    else days.set(day, [value]);
  }
  return rounded(new Map([...days].map(([day, values]) => [day, values.reduce((sum, value) => sum + value) / values.length])), 10);
}

const rounded = (days: Map<string, number>, parts: number) => new Map([...days].map(([day, value]) => [day, Math.round(value * parts) / parts]));
