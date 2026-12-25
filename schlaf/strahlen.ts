/** Rechnet Nächte in Strahlen um: nebeneinander die Tage, von oben nach unten der Abend bis zum Morgen. */
import { type Period, bounds, slotsOf } from "../diagramme/zeitraum";
import { valueText } from "../heute/texte";
import type { Phase, PhaseNight } from "./phasen";
import { middleHalf } from "./rechnen";
import { nightName } from "./texte";

/** `slot`: Platz von links. `from`: Minuten nach dem oberen Rand. `code`: Phasen hintereinander mit ihrer Dauer in Minuten, siehe `piecesOf`. */
export type Ray = { day: string; slot: number; from: number; code: string; title: string; text: string };
export type Light = {
  title: string;
  text: string;
  slots: number;
  /** Minuten vom oberen bis zum unteren Rand. */
  height: number;
  rays: Ray[];
  /** `at`: Abstand vom Rand in Prozent. */
  hours: { at: number; text: string }[];
  ticks: { at: number; text: string; minor?: boolean }[];
};

const letters: Record<Phase, string> = { deep: "d", rem: "r", core: "c", unspecified: "u", awake: "a" };
const EVENING = 18 * 60;
const DAY = 24 * 60;
const DAY_MS = 86_400_000;
const round = (value: number) => Math.round(value * 100) / 100;
const clock = (minutes: number) => valueText("sleep", (minutes + EVENING) % DAY);

/** Ohne einzelne Ausreißer, etwa Schlaf am Tag nach einer durchgemachten Nacht. Sie würden das Bild zusammendrücken. */
function usual(values: number[]) {
  if (values.length < 5) return values;
  const [low, high] = middleHalf(values);
  const apart = (high - low) * 1.5 + 90;
  return values.filter((value) => value >= low - apart && value <= high + apart);
}

/** Der Zeitraum als Nordlicht. `null`, wenn von keiner Nacht darin die Uhrzeiten da sind oder es nur um einen Tag geht. */
export function lightOf(nights: Iterable<PhaseNight>, period: Period, today: string, timeZone: string): Light | null {
  const { first, last } = bounds(period);
  const list = [...nights].filter(({ day }) => day >= first && day <= last);
  if (period.view === "tag" || !list.length) return null;

  const placeOf = (day: string) => Math.round((Date.parse(day) - Date.parse(first)) / DAY_MS);
  const slots = placeOf(last) + 1;
  const [beds, rises] = [list.map(({ bed }) => bed), list.map(({ rise }) => rise)].map((values) => values.sort((a, b) => a - b)) as [number[], number[]];
  const top = Math.floor(Math.min(...usual(beds)) / 60) * 60;
  const bottom = Math.ceil(Math.max(...usual(rises)) / 60) * 60;
  const height = bottom - top;
  const middle = (values: number[]) => clock(Math.round(values[Math.floor(values.length / 2)]! / 10) * 10);

  const step = height > 9 * 60 ? 180 : 120;
  const firstHour = Math.ceil((top + EVENING) / step) * step - EVENING;
  const hours = Array.from({ length: Math.floor((bottom - firstHour) / step) + 1 }, (_, index) => firstHour + index * step);
  return {
    title: list.length === 1 ? "1 Nacht" : `${list.length} Nächte`,
    text: list.length === 1 ? `Von ${list[0]!.asleep} bis ${list[0]!.awake} Uhr` : `Meist von ${middle(beds)} bis ${middle(rises)} Uhr`,
    slots,
    height,
    rays: list.map((night) => ({ day: night.day, slot: placeOf(night.day), from: night.bed - top, code: codeOf(night), title: nightName(night.day, today), text: textOf(night) })),
    hours: hours.map((minutes) => ({ at: round(((minutes - top) / height) * 100), text: String((minutes / 60 + 18) % 24) })),
    ticks: slotsOf(period, timeZone).flatMap(({ key, tick, minorTick }) =>
      tick === undefined ? [] : [{ at: round(((placeOf(key.length === 7 ? `${key}-15` : key) + 0.5) / slots) * 100), text: tick, ...(minorTick && { minor: true }) }]),
  };
}

function textOf({ asleep, awake, minutes, besides }: PhaseNight) {
  const total = minutes.deep + minutes.rem + minutes.core + minutes.unspecified + besides;
  return `${asleep} bis ${awake} Uhr, ${valueText("sleep", total)}\u00a0Std.${minutes.deep ? `, tief ${valueText("sleep", minutes.deep)}` : ""}`;
}

/** „c120a5d40“: 120 Minuten Kern, 5 wach, 40 tief. „-“ steht für Zeit ohne Messung. */
function codeOf({ steps }: PhaseNight) {
  let end = 0;
  const part = (letter: string, to: number) => {
    const minutes = Math.round(to) - end;
    end = Math.round(to);
    return minutes > 0 ? letter + minutes : "";
  };
  return steps.map(({ phase, from, to }) => part("-", from) + part(letters[phase], to)).join("");
}

/** Liest `code` wieder. `from` und `to` sind Minuten seit dem Einschlafen. */
export function piecesOf(code: string): { letter: string; from: number; to: number }[] {
  let from = 0;
  return [...code.matchAll(/([a-z-])(\d+)/g)].map(([, letter, minutes]) => ({ letter: letter!, from, to: (from += Number(minutes)) }));
}
