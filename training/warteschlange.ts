import type { Workout } from "./eingabe";

/** Ein Training, das noch nicht beim Server ist. `refused`: Er hat es abgelehnt, noch einmal senden hilft nicht. */
export type Waiting = { workout: Workout; refused?: string };
type Answer = { error: string; final?: true } | { done: true };

export const parseWaiting = (value: unknown): Waiting[] | null => (Array.isArray(value) ? (value as Waiting[]).filter((item) => typeof item?.workout?.id === "string" && Array.isArray(item.workout.sets)) : null);
/** Dasselbe Training steht nur einmal darin. */
export const add = (list: Waiting[] | null, workout: Workout): Waiting[] => [...(list ?? []).filter((item) => item.workout.id !== workout.id), { workout }];
export const remove = (list: Waiting[] | null, id: string): Waiting[] | null => {
  const rest = (list ?? []).filter(({ workout }) => workout.id !== id);
  return rest.length ? rest : null;
};
const refuse = (list: Waiting[] | null, id: string, refused: string): Waiting[] | null => list?.map((item) => (item.workout.id === id ? { ...item, refused } : item)) ?? null;

/**
 * Sendet nacheinander, was wartet. Bei einer Störung hört es auf, der Rest kommt beim nächsten Mal.
 * Was der Server ablehnt, bleibt sichtbar liegen und hält die anderen nicht auf. Gibt zurück, was dazwischenkam.
 */
export async function deliver(waiting: Waiting[], send: (workout: Workout) => Promise<Answer>, change: (update: (list: Waiting[] | null) => Waiting[] | null) => void): Promise<string | undefined> {
  for (const { workout, refused } of waiting) {
    if (refused) continue;
    const answer = await send(workout);
    if ("done" in answer) change((list) => remove(list, workout.id));
    else if (answer.final) change((list) => refuse(list, workout.id, answer.error));
    else return answer.error;
  }
}
