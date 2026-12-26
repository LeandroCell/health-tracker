"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const subscribe = (update: () => void) => {
  listeners.add(update);
  window.addEventListener("storage", update);
  return () => {
    listeners.delete(update);
    window.removeEventListener("storage", update);
  };
};
/** Safari sperrt den Speicher im privaten Modus. Dann gilt der Wert bis zum Neuladen. */
const fallback = new Map<string, string>();
const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? fallback.get(key) ?? null;
  } catch {
    return fallback.get(key) ?? null;
  }
};

function parsed<Value>(text: string | null, parse: (value: unknown) => Value | null) {
  try {
    return text === null ? null : parse(JSON.parse(text));
  } catch {
    return null;
  }
}

/** Merkt sich etwas auf diesem Gerät, getrennt nach Person. `parse` prüft, was dort steht. Auf dem Server ist es `undefined`. */
export function useRemembered<Value>(name: string, person: string, parse: (value: unknown) => Value | null) {
  const key = `training-${name}:${person}`;
  const text = useSyncExternalStore(subscribe, () => read(key), () => undefined);
  const value = useMemo(() => (text === undefined ? undefined : parsed(text, parse)), [text, parse]);
  const remember = useCallback((change: Value | null | ((now: Value | null) => Value | null)) => {
    // Mit einer Funktion zählt, was jetzt gespeichert ist, nicht was beim letzten Zeichnen galt.
    const next = typeof change === "function" ? (change as (now: Value | null) => Value | null)(parsed(read(key), parse)) : change;
    if (next === null) fallback.delete(key);
    else fallback.set(key, JSON.stringify(next));
    try {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Der Wert steht noch in `fallback`.
    }
    for (const update of listeners) update();
  }, [key, parse]);
  return [value, remember] as const;
}
