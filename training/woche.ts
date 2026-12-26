import { type PlanItem, type Program, daysOf, partsOf, secondsOf } from "./programme";
import { type Goal, withGoal } from "./ziel";

export const weekdays = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
/** Montag, Dienstag, Donnerstag und Freitag, wie die Pläne gedacht sind. */
export const usualDays = [0, 1, 3, 4];
export const parseDays = (value: unknown) =>
  Array.isArray(value) && value.length > 0 && value.every((day) => Number.isInteger(day) && day >= 0 && day < 7) ? [...new Set(value as number[])].sort() : null;

export const durations = [20, 30, 45, 60, 75, 90];
export const parseMinutes = (value: unknown) => (durations.includes(value as number) ? (value as number) : null);

/** Ein Trainingstag dieser Woche: Wochentag und welcher Tag des Programms dran ist. */
export type Slot = { weekday: number; day: number };
/** Tage seit 1970. Der 1.1.1970 war ein Donnerstag. */
const count = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
export const weekdayOf = (date: string) => (count(date) + 3) % 7;

/** Diese Tage des Programms wechseln sich ab. Bei ein oder zwei Trainings pro Woche ist jedes für den ganzen Körper. */
export const rotationOf = (chosen: number[]) => (chosen.length <= 2 ? [4, 5] : [0, 1, 2, 3]);

/** Verteilt das Programm auf die gewählten Wochentage. Geht es nicht auf, macht die nächste Woche dort weiter, wo diese aufhört. */
export function weekPlan(chosen: number[], today: string): Slot[] {
  const rotation = rotationOf(chosen);
  const week = Math.floor((count(today) + 3) / 7);
  return chosen.map((weekday, index) => ({ weekday, day: rotation[(week * chosen.length + index) % rotation.length]! }));
}
/** Heute oder das nächste Training, sonst das erste der Woche. */
export const nextSlot = (slots: Slot[], today: string) => slots.find(({ weekday }) => weekday >= weekdayOf(today)) ?? slots[0]!;

/** Kürzt oder verlängert einen Tag auf etwa `minutes`. Die wichtigsten Übungen stehen vorn und bleiben. Ohne Angabe gilt der Plan. */
export function fitTo(items: PlanItem[], minutes: number | null): PlanItem[] {
  if (!minutes) return items;
  const target = minutes * 60;
  const parts = partsOf(items);
  const plain = (list: typeof parts.work) => list.map(({ item }) => item);
  let [warmup, work, finish, stretch] = [plain(parts.warmup), plain(parts.work), plain(parts.finish), plain(parts.stretch)];
  const all = () => [...warmup, ...work, ...finish, ...stretch];
  if (secondsOf(all()) > target) {
    // Aufwärmen, Ausdauer und Dehnen schrumpfen mit, fallen aber nie ganz weg.
    const most = minutes <= 30 ? 90 : 180;
    warmup = warmup.slice(0, minutes <= 20 ? 2 : undefined).map((item) => ({ ...item, from: Math.min(item.from, most), to: Math.min(item.to, most) }));
    stretch = stretch.slice(0, minutes <= 30 ? 2 : undefined);
    const share = Math.max(Math.floor(target / 5 / 60), 3) * 60;
    finish = finish.length === 1
      ? finish.map((item) => ({ ...item, from: Math.min(item.from, share), to: Math.min(item.to, share) }))
      : finish.map((item) => ({ ...item, sets: Math.min(item.sets, Math.max(Math.floor(minutes / 15), 1)) }));
    const lessSets = (above: number) => {
      const index = work.findLastIndex(({ sets }) => sets > above);
      if (index >= 0) work = work.with(index, { ...work[index]!, sets: work[index]!.sets - 1 });
      return index >= 0;
    };
    const lessWork = (above: number) => work.length > above && ((work = work.slice(0, -1)), true);
    while (secondsOf(all()) > target && (lessSets(3) || lessWork(4) || lessSets(2) || lessWork(2)));
  }
  // Bleibt Zeit übrig: reihum ein Satz mehr, höchstens sechs je Übung. Zwei Minuten darüber sind in Ordnung.
  for (let index = 0, full = 0; full < work.length; index = (index + 1) % work.length) {
    const item = work[index]!;
    const more = work.with(index, { ...item, sets: item.sets + 1 });
    if (item.sets >= 6 || secondsOf([...warmup, ...more, ...finish, ...stretch]) > target + 120) full++;
    else [work, full] = [more, 0];
  }
  return all();
}

/** Was an einem Tag wirklich dran ist, nach Ziel und Dauer. */
export const sessionOf = (program: Program, day: number, goal: Goal, minutes: number | null) => fitTo(withGoal(daysOf(program)[day]!.items, goal, program.key), minutes);
