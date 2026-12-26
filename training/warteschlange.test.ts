import { expect, test } from "vitest";
import type { Workout } from "./eingabe";
import { type Waiting, add, deliver, parseWaiting, remove } from "./warteschlange";

const workout = (id: string): Workout => ({ id, startedAt: "2026-01-15T17:00:00.000Z", timeZone: "Europe/Berlin", seconds: 60, name: "Erfunden", program: "gym", goal: "build", kcal: null, sets: [{ exercise: "armkreisen", set: 1, seconds: 45 }] });
function queue(...ids: string[]) {
  const state = { list: ids.reduce<Waiting[] | null>((list, id) => add(list, workout(id)), null), sent: [] as string[] };
  const go = (answer: (id: string) => { error: string; final?: true } | { done: true }) =>
    deliver(state.list ?? [], async ({ id }) => { state.sent.push(id); return answer(id); }, (update) => { state.list = update(state.list); });
  return { state, go };
}

test("zwei Trainings ohne Netz kommen später beide genau einmal an", async () => {
  const { state, go } = queue("a", "b");
  expect(await go(() => ({ error: "Keine Verbindung" }))).toBe("Keine Verbindung");
  expect(state.list).toHaveLength(2);
  expect(state.sent).toEqual(["a"]);
  state.sent = [];
  expect(await go(() => ({ done: true }))).toBeUndefined();
  expect(state).toEqual({ list: null, sent: ["a", "b"] });
});

test("ein abgelehntes Training hält das nächste nicht auf und verschwindet nicht still", async () => {
  const { state, go } = queue("a", "b");
  await go((id) => (id === "a" ? { error: "Passt nicht", final: true } : { done: true }));
  expect(state.list).toEqual([{ workout: workout("a"), refused: "Passt nicht" }]);
  state.sent = [];
  await go(() => ({ done: true }));
  expect(state.sent).toEqual([]);
  expect(remove(state.list, "a")).toBeNull();
});

test("was während des Sendens dazukommt, bleibt in der Liste", async () => {
  const { state } = queue("a");
  await deliver(state.list!, async () => { state.list = add(state.list, workout("b")); return { done: true }; }, (update) => { state.list = update(state.list); });
  expect(state.list!.map((item) => item.workout.id)).toEqual(["b"]);
});

test("dasselbe Training wartet nur einmal, Unsinn auf dem Gerät fällt weg", () => {
  expect(add(add(null, workout("a")), workout("a"))).toHaveLength(1);
  expect(parseWaiting([{ workout: workout("a") }, null, { workout: {} }, 5])).toEqual([{ workout: workout("a") }]);
  expect(parseWaiting("x")).toBeNull();
});
