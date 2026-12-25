/** Was das Schlafmodul in Worten sagt. Nur der Vergleich mit den eigenen Nächten, keine Ratschläge. */
import { formatValue } from "../diagramme/werte";
import { shiftDay } from "../heute/rechnen";
import { dateOf, dayName } from "../heute/texte";
import type { Sleep } from "./rechnen";

export function nightName(day: string, today: string): string {
  if (day === today) return "Letzte Nacht";
  if (day === shiftDay(today, -1)) return "Nacht auf gestern";
  return day > shiftDay(today, -7) ? `Nacht auf ${dayName(day, today)}` : `Nacht auf den ${dateOf(day, today)}`;
}

/** „1 Std.“, „2 Std. 10 Min.“, „45 Min.“ */
export const lengthText = (minutes: number) => formatValue(minutes, "duration").replace(" 0 Min.", "");

/** Weniger als eine Viertelstunde ist nicht der Rede wert, wie bei der Erholung. */
export function balanceText(total: number): string {
  if (Math.abs(total) < 15) return "So viel wie sonst";
  return `${lengthText(Math.abs(total))} ${total > 0 ? "mehr" : "weniger"}`;
}

/** Eine Nacht im Vergleich, mit demselben Maß wie der Mond. */
export function compareText(value: number, { reading: { usual }, full, known }: Pick<Sleep, "reading" | "full" | "known">): string {
  if (usual) {
    const change = value - usual.average;
    return Math.abs(change) < usual.limit ? "Wie sonst" : `${lengthText(Math.abs(change))} ${change > 0 ? "mehr" : "weniger"} als sonst`;
  }
  if (known === 1) return "Deine erste Nacht";
  return value >= full ? "Deine längste Nacht bisher" : `${lengthText(full - value)} kürzer als deine längste`;
}

/** Zählt die Nächte je Viertelstunde. Liegen sie weit auseinander, werden die Plätze größer, damit sie nebeneinander passen. */
export function binsOf(values: number[]): { start: number; step: number; counts: number[] } {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const placesAt = (size: number) => Math.floor(high / size) - Math.floor(low / size) + 1;
  const step = [15, 30].find((size) => placesAt(size) <= 24) ?? 60;
  const first = Math.floor(low / step);
  const counts = Array<number>(placesAt(step)).fill(0);
  for (const value of values) counts[Math.floor(value / step) - first]! += 1;
  return { start: first * step, step, counts };
}

/** Umriss des beleuchteten Teils in einem Feld von 100 × 100. Der Anteil an der Fläche ist genau `share`. */
export function moonPath(share: number): string {
  const width = Math.round(Math.abs(1 - 2 * share) * 500) / 10;
  return `M50 0A50 50 0 0 1 50 100A${width} 50 0 0 ${share < 0.5 ? 0 : 1} 50 0`;
}
