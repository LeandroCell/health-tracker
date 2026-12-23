/** Macht aus gespeicherten Werten die Punkte eines Diagramms. Fehlende Werte bleiben leer (`null`). */
import { type Period, type Slot, bounds, slotsOf } from "./zeitraum";

/** Höchstens einer pro Tag. Gibt es mehrere Quellen, wählt vorher die Stelle aus, die die Daten lädt. */
export type DayValue = { day: string; value: number };
/** Beginn der Stunde als Zeitpunkt, dazu Schnitt, Minimum und Maximum. */
export type HourValue = { start: string; value: number; min: number; max: number };
/** „duration“ steht für Minuten, angezeigt als Stunden und Minuten. */
export type Format = "duration" | { unit: string; digits?: number };
export type Point = Slot & { value: number | null; low?: number; high?: number; text: string; detail?: string };
export type Tick = { value: number; label: string };

const EMPTY = { value: null, text: "Kein Wert" };
const HOUR = 3_600_000;

const formatNumber = (value: number, digits = 0) => value.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** „3 Tagen“, „1 Tag“ */
const countOf = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function formatValue(value: number, format: Format): string {
  if (format !== "duration") return `${formatNumber(value, format.digits)} ${format.unit}`;
  const minutes = Math.round(value);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} Std. ${minutes % 60} Min.` : `${minutes} Min.`;
}

/** Punkte für Woche, Monat und Jahr. Im Jahr ist ein Punkt der Schnitt der vorhandenen Tage eines Monats. */
export function dayPoints(period: Period, days: DayValue[], format: Format): Point[] {
  const byDay = unique(days.map(({ day, value }) => [day, value]));
  // Tage und Monate brauchen keine Zeitzone, sie stehen schon fest.
  return slotsOf(period, "UTC").map((slot) => {
    if (period.view !== "jahr") {
      const value = byDay.get(slot.key);
      return value === undefined ? { ...slot, ...EMPTY } : { ...slot, value, text: formatValue(value, format) };
    }
    const values = [...byDay].filter(([day]) => day.startsWith(slot.key)).map(([, value]) => value);
    if (values.length === 0) return { ...slot, ...EMPTY };
    const value = average(values);
    return { ...slot, value, text: formatValue(value, format), detail: `Schnitt aus ${countOf(values.length, "Tag", "Tagen")}` };
  });
}

/** Punkte für einen Tag, einer je Stunde. */
export function hourPoints(day: string, timeZone: string, hours: HourValue[], format: Format): Point[] {
  const slots = slotsOf({ view: "tag", day }, timeZone);
  const start = Date.parse(slots[0]!.key);
  const byHour = unique(hours.map((hour) => [Math.floor((Date.parse(hour.start) - start) / HOUR), hour]));
  const digits = format === "duration" ? 0 : format.digits;
  return slots.map((slot, index) => {
    const hour = byHour.get(index);
    if (!hour) return { ...slot, ...EMPTY };
    return {
      ...slot, value: hour.value, low: hour.min, high: hour.max, text: formatValue(hour.value, format),
      detail: `${formatNumber(hour.min, digits)} bis ${formatNumber(hour.max, digits)}`,
    };
  });
}

/** Die Tageswerte innerhalb des Zeitraums. */
export function valuesIn(period: Period, days: DayValue[]): number[] {
  const { first, last } = bounds(period);
  const byDay = unique(days.map(({ day, value }) => [day, value]));
  return [...byDay].filter(([day]) => day >= first && day <= last).map(([, value]) => value);
}

/** Was über dem Diagramm steht, solange nichts gewählt ist. */
export function summaryOf(values: number[], format: Format, one: string, many: string): { text: string; label: string } {
  return { text: formatValue(average(values), format), label: `Schnitt aus ${countOf(values.length, one, many)}` };
}

/** Runde Werte für die senkrechte Achse. Der erste und der letzte umschließen alle Werte. */
export function axisOf(values: number[], fromZero: boolean, format: Format): Tick[] {
  const scale = format === "duration" ? 60 : 1;
  const digits = format === "duration" ? 0 : (format.digits ?? 0);
  let low = fromZero ? 0 : Math.min(...values) / scale;
  let high = Math.max(...values) / scale;
  // Sonst sähen 80,0 und 80,1 kg aus wie ein Sprung.
  const missing = fromZero ? 0 : Math.max(0, Math.abs(high) * 0.05 - (high - low));
  low -= missing / 2;
  high += missing / 2;

  const smallest = 10 ** -digits;
  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(smallest, [1, 2, 5, 10].map((factor) => factor * power).find((size) => size >= rough)!);
  const ticks: Tick[] = [];
  const first = Math.floor(low / step);
  // Auch bei lauter Nullen braucht die Achse eine Höhe.
  const last = Math.max(Math.ceil(high / step), first + 1);
  for (let index = first; index <= last; index++) {
    const label = formatNumber(index * step, step < 1 ? digits : 0);
    ticks.push({ value: index * step * scale, label: format === "duration" ? `${label} Std.` : label });
  }
  return ticks;
}

/** Zwei Werte für dieselbe Stelle hieße raten, welcher stimmt. */
function unique<Key, Value>(entries: [Key, Value][]): Map<Key, Value> {
  const map = new Map<Key, Value>();
  for (const [key, value] of entries) {
    if (map.has(key)) throw new Error(`Zwei Werte für ${key}`);
    map.set(key, value);
  }
  return map;
}
