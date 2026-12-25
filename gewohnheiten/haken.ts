"use client";

import { unstable_rethrow } from "next/navigation";
import { useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { localDay } from "../diagramme/zeitraum";
import { setCheck } from "./aktionen";
import type { Check } from "./eingabe";
import type { Habit } from "./rechnen";

const OFFLINE = "Keine Verbindung. Versuch es gleich noch einmal, doppelt gespeichert wird nichts.";
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Schickt etwas an den Server und gibt zurück, was dagegen spricht. Weiterleitungen zur Anmeldung laufen weiter. */
export async function send(action: () => Promise<{ error: string } | { done: true }>): Promise<string | undefined> {
  try {
    const result = await action();
    return "error" in result ? result.error : undefined;
  } catch (error) {
    unstable_rethrow(error);
    return OFFLINE;
  }
}

function everyMoment(update: () => void) {
  const timer = setInterval(update, 10_000);
  document.addEventListener("visibilitychange", update);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", update);
  };
}

/** Der Kalendertag des Geräts. Bleibt die Seite über Mitternacht offen, rückt er weiter. `first` gilt, bis der Browser übernimmt. */
export const useToday = (first: string) => useSyncExternalStore(everyMoment, () => localDay(new Date(), zone()), () => first);

/** Haken erscheinen sofort. Scheitert das Speichern, springen sie zurück, und `problem` sagt, warum. */
export function useChecks(habits: Habit[]) {
  const [shown, apply] = useOptimistic(habits, (list, { habitId, day, done }: Check) =>
    list.map((habit) => (habit.id === habitId ? { ...habit, days: [...habit.days.filter((other) => other !== day), ...(done ? [day] : [])] } : habit)));
  const [problem, setProblem] = useState<string>();
  const [, start] = useTransition();
  const check = (habitId: string, day: string, done: boolean) => {
    setProblem(undefined);
    start(async () => {
      apply({ habitId, day, done });
      setProblem(await send(() => setCheck({ habitId, day, done, timeZone: zone() })));
    });
  };
  return { shown, check, problem };
}

/** Farben nach der Reihenfolge des Anlegens. Beendete zählen mit, damit sich nichts umfärbt. */
export const withHue = (habits: Habit[]) => habits.map((habit, index) => ({ ...habit, hue: index % 6 }));
