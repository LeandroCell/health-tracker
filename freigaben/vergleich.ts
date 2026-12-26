import { type StoredValue, pick } from "../heute/werte";
import { shiftDay } from "../heute/rechnen";
import { type Shareable, shareable } from "./messwerte";

export const DAYS = 30;

/** Heute zählt mit. */
export const period = (today: string) => ({ from: shiftDay(today, 1 - DAYS), to: today });

export type Comparison = { metric: Shareable; days: number; mine: number | null; theirs: number | null };

const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

/**
 * Der Schnitt beider Personen über dieselben Tage. `shares` ist, was die angemeldete Person freigegeben hat.
 * Was der andere freigegeben hat, zeigt sich an seinen Werten: Andere gibt die Datenbank nicht heraus.
 */
export function compare(shares: Shareable[], mine: StoredValue[], theirs: StoredValue[]): Comparison[] {
  return (Object.keys(shareable) as Shareable[]).flatMap((metric) => {
    const [own, other] = [pick(mine, metric), new Map(pick(theirs, metric).map(({ day, value }) => [day, value]))];
    if (!shares.includes(metric) || other.size === 0) return [];
    const both = own.filter(({ day }) => other.has(day));
    return [{ metric, days: both.length, mine: average(both.map(({ value }) => value)), theirs: average(both.map(({ day }) => other.get(day)!)) }];
  });
}
