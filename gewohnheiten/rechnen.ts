/** Serien, Wochenstand und Meilensteine. Gespeichert sind nur die Haken, alles andere entsteht hier. Tage sind Texte wie „2026-01-15“. */
import { shiftDay } from "../heute/rechnen";

export type Habit = {
  id: string;
  name: string;
  symbol: string;
  /** An so vielen Tagen pro Woche, 7 heißt täglich. */
  goal: number;
  /** Die abgehakten Tage. */
  days: string[];
  archived: boolean;
};

export type Progress = {
  /** Tägliche Gewohnheiten zählen Tage, alle anderen Wochen mit erreichtem Ziel. */
  unit: "day" | "week";
  /** Haken in der laufenden Woche. */
  week: number;
  streak: number;
  best: number;
  /** Erreicht wird mit der längsten Serie, deshalb bleibt ein Meilenstein nach einer Pause stehen. */
  milestones: { at: number; reached: boolean }[];
  /** Was der laufenden Serie bis zum nächsten fehlt. Nach dem letzten gibt es keinen. */
  next?: { at: number; missing: number };
};

const steps = { day: [7, 30, 100, 365], week: [4, 12, 26, 52] };

/** Der Montag der Woche. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return shiftDay(day, -((weekday + 6) % 7));
}

/** Haken je Woche, mit dem Montag als Schlüssel. Doppelte und künftige Tage zählen nicht. */
export function checksPerWeek(days: string[], today: string): Map<string, number> {
  const weeks = new Map<string, number>();
  for (const day of new Set(days)) {
    if (day > today) continue;
    const start = weekStart(day);
    weeks.set(start, (weeks.get(start) ?? 0) + 1);
  }
  return weeks;
}

export function progress({ goal, days }: Pick<Habit, "goal" | "days">, today: string): Progress {
  const weeks = checksPerWeek(days, today);
  const unit = goal === 7 ? "day" : "week";
  const length = unit === "day" ? 1 : 7;
  const current = unit === "day" ? today : weekStart(today);
  /** Geschaffte Tage oder Wochen. */
  const done = new Set(unit === "day" ? days.filter((day) => day <= today) : [...weeks].filter(([, count]) => count >= goal).map(([start]) => start));

  /** Länge der Serie, die an dieser Stelle endet. */
  const lengthTo = (end: string) => {
    let count = 0;
    for (let at = end; done.has(at); at = shiftDay(at, -length)) count++;
    return count;
  };
  // Was heute oder diese Woche noch offen ist, reißt die Serie nicht.
  const streak = lengthTo(done.has(current) ? current : shiftDay(current, -length));
  const ends = [...done].filter((at) => !done.has(shiftDay(at, length)));
  const best = Math.max(0, ...ends.map(lengthTo));
  const next = steps[unit].find((at) => at > streak);

  return {
    unit,
    week: weeks.get(weekStart(today)) ?? 0,
    streak,
    best,
    milestones: steps[unit].map((at) => ({ at, reached: best >= at })),
    ...(next && { next: { at: next, missing: next - streak } }),
  };
}
