/** Der Tag als Linie. Unter dem Horizont liegt die Nacht, darüber zieht die Sonne. Alle Zeiten sind Minuten seit Mitternacht des Tages. */
import type { Phase } from "../schlaf/phasen";
import { clockText, type DiaryEvent, type Part } from "./bericht";

/** `steps` zählen ab dem Einschlafen, wie in schlaf/phasen.ts. */
export type NightLine = { from: number; to: number; steps: { phase: Phase; from: number; to: number }[] };

export type Horizon = {
  /** Höhe der Linie. Alle Maße sind Hundertstel der Fläche, von links oben. */
  level: number;
  /** `up`: wie hoch die Sonne steht, von 0 (untergegangen) bis 1. */
  sun: { x: number; y: number; up: number };
  /** Pfade in einem Feld von 1000 mal 1000. `water` ist die Nacht, `path` der Weg der Sonne bis jetzt, `rest` was noch kommt. */
  water: string | null;
  path: string;
  rest: string;
  /** Einschlafen und Aufwachen. Nur, wenn beide gemessen sind. */
  marks: { x: number; text: string }[];
  dots: { x: number; y: number; icon: DiaryEvent["icon"]; count: number }[];
};

const MIDNIGHT = 24 * 60;
/** Ohne gemessene Nacht beginnt der Bogen hier. Eine Uhrzeit steht dann nicht daran. */
const DAWN = 6 * 60;
/** Wie tief die Linie in einer Phase liegt. */
const depth: Record<Phase, number> = { awake: 0.06, rem: 0.36, core: 0.64, unspecified: 0.64, deep: 1 };
/** Horizont, Höhe des Bogens und Tiefe der Nacht. Auf der kleinen Karte bleibt der Bogen unter der Schrift. */
const frames = {
  large: { morning: { level: 54, up: 34, down: 30 }, evening: { level: 78, up: 44, down: 0 } },
  small: { morning: { level: 66, up: 30, down: 24 }, evening: { level: 86, up: 28, down: 0 } },
};
/** So nah beieinander passen zwei Punkte nicht nebeneinander. */
const CLOSE = 8;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const round = (value: number) => Math.round(value * 10) / 10;

export function horizonOf({ part, now, night, events, small = false }: { part: Part; now: number; night: NightLine | null; events: DiaryEvent[]; small?: boolean }): Horizon {
  const { level, up, down } = frames[small ? "small" : "large"][part];
  const wake = night?.to ?? Math.min(DAWN, now);
  const time = Math.max(now, wake);
  const [first, last] = part === "morning"
    ? [night ? night.from - 45 : wake - 8 * 60, Math.max(wake + 150, time + 60)]
    : [Math.min(wake, ...events.map(({ at }) => at)) - 60, MIDNIGHT + 40];
  const across = (at: number) => clamp(((at - first) / (last - first)) * 100, 0, 100);
  // Um Mitternacht ist der Tag zu Ende. Wann jemand schlafen geht, weiß die App vorher nicht.
  const height = (at: number) => Math.sin(Math.PI * clamp((at - wake) / (MIDNIGHT - wake), 0, 1));
  const above = (at: number) => level - up * height(at);

  const arc = (from: number, to: number) => {
    const count = Math.max(2, Math.ceil((to - from) / 15));
    return Array.from({ length: count + 1 }, (_, index) => {
      const at = from + ((to - from) * index) / count;
      return `${index ? "L" : "M"}${round(across(at) * 10)} ${round(above(at) * 10)}`;
    }).join("");
  };
  const set = time >= MIDNIGHT;
  const until = Math.min(time, MIDNIGHT);

  const dots: Horizon["dots"] = [];
  for (const { at, icon } of part === "evening" ? events : []) {
    const x = clamp(across(at), 4, 96);
    const before = dots.at(-1);
    if (before && x - before.x < CLOSE) before.count++;
    else dots.push({ x: round(x), y: round(above(at) - (at < wake ? 6 : 0)), icon, count: 1 });
  }

  return {
    level,
    sun: { x: round(across(until)), y: round(set ? level + 9 : above(until)), up: set ? 0 : clamp(height(until), 0.02, 1) },
    water: part === "morning" && night ? waterOf(night, across, (phase) => level + down * depth[phase], level) : null,
    path: arc(wake, until),
    rest: set ? "" : arc(until, Math.min(last, MIDNIGHT)),
    marks: night ? [...(part === "morning" ? [{ x: round(across(night.from)), text: clockText(night.from + (night.from < 0 ? MIDNIGHT : 0)) }] : []), { x: round(across(night.to)), text: clockText(night.to) }] : [],
    dots,
  };
}

/** Die Nacht als weiche Stufen. Sie beginnt und endet am Horizont. */
function waterOf({ from, to, steps }: NightLine, across: (at: number) => number, below: (phase: Phase) => number, level: number): string {
  // Bei einer Zeitumstellung ist die Nacht nach der Uhr eine Stunde kürzer oder länger als gemessen.
  const length = steps.at(-1)?.to || 1;
  const x = (at: number) => across(from + (at * (to - from)) / length) * 10;
  let [path, y, before] = [`M${round(x(0))} ${round(level * 10)}`, level * 10, x(0)];
  const turn = (at: number, next: number, room: number) => {
    const wide = Math.min(7, room / 2);
    path += `L${round(at - wide)} ${round(y)}C${round(at)} ${round(y)} ${round(at)} ${round(next)} ${round(at + wide)} ${round(next)}`;
    y = next;
  };
  for (const { phase, from: start, to: end } of steps) {
    turn(Math.max(x(start), before), below(phase) * 10, x(end) - x(start));
    before = x(start);
  }
  const end = x(length);
  path += `L${round(end - 3)} ${round(y)}C${round(end)} ${round(y)} ${round(end)} ${round(level * 10)} ${round(end)} ${round(level * 10)}`;
  return path;
}
