"use client";

import { unstable_rethrow } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveWorkout } from "./aktionen";
import type { Workout } from "./eingabe";
import { useRemembered } from "./gemerkt";
import { add, deliver, parseWaiting, remove } from "./warteschlange";

/** Trainings, die noch auf dem Gerät warten. Sie gehen von selbst raus, sobald es geht. */
export function useOutbox(person: string) {
  const [waiting, change] = useRemembered("wartet", person, parseWaiting);
  const [problem, setProblem] = useState<"offline" | "server">();
  const latest = useRef(waiting);
  const run = useRef({ busy: false, again: false });
  useEffect(() => { latest.current = waiting; });
  const send = useCallback(async () => {
    // Es sendet immer nur einer. Wer dazwischenkommt, löst danach eine weitere Runde aus.
    if (run.current.busy) return void (run.current.again = true);
    run.current.busy = true;
    try {
      do {
        run.current.again = false;
        let offline = false;
        const failed = await deliver(latest.current ?? [], async (workout) => {
          try {
            return await saveWorkout(person, workout);
          } catch (error) {
            unstable_rethrow(error);
            offline = true;
            return { error: "Keine Verbindung." };
          }
        }, change);
        setProblem(failed ? (offline ? "offline" : "server") : undefined);
      } while (run.current.again);
    } finally {
      run.current.busy = false;
    }
  }, [person, change]);
  const open = waiting?.filter(({ refused }) => !refused).map(({ workout }) => workout.id).join(" ");
  useEffect(() => {
    if (!open) return;
    const again = () => void send();
    again();
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [open, send]);
  return {
    waiting: waiting ?? [], problem, retry: () => void send(),
    put: (workout: Workout) => change((list) => add(list, workout)),
    drop: (id: string) => change((list) => remove(list, id)),
  };
}
export type Outbox = ReturnType<typeof useOutbox>;
