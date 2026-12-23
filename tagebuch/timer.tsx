"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { Actions, Button, ButtonLink, Notice } from "../ui/bausteine";
import { saveExercise } from "./aktionen";
import { WhenReady } from "./bereit";
import { minutesText } from "./eintrag";
import styles from "./timer.module.css";
import { DURATIONS, type Kind, type Session, clockText, kinds, phaseAt, sessionAt, toDraft } from "./uebung";

const OFFLINE = "Keine Verbindung. Lass diese Seite offen, dann speichern wir von selbst, sobald du wieder Internet hast.";

/** Laufende Übung, solange die App offen ist. Sie steht nur im Arbeitsspeicher des Browsers und gilt nur für dieses Konto. */
let current: { owner: string; session: Session } | undefined;

type Message = { tone: "info" | "good" | "bad"; text: string };

export function ExerciseTimer({ owner }: { owner: string }) {
  const [kind, setKind] = useState<Kind>("breathing");
  const [minutes, setMinutes] = useState(5);
  const [session, setSession] = useState(() => (current?.owner === owner ? current.session : null));
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState<Message>();
  const [pending, startSaving] = useTransition();
  const view = useRef<HTMLDivElement>(null);

  // Effekte laufen nur im Browser. Auf dem Server gehörte diese Variable allen gemeinsam.
  useEffect(() => {
    current = session ? { owner, session } : undefined;
  }, [owner, session]);

  const { elapsed, fullMinutes, state } = session ? sessionAt(session, now) : { elapsed: 0, fullMinutes: 0, state: "idle" as const };
  const running = state === "running";

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 200);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);

  useScreenOn(running);

  // Wechselt die Ansicht, verschwindet der Knopf mit dem Fokus. Beim ersten Anzeigen bleibt der Fokus, wo er ist.
  const shown = useRef(state);
  useEffect(() => {
    if (shown.current !== state) view.current?.focus();
    shown.current = state;
  }, [state]);

  const save = () => {
    if (!session) return;
    setMessage(undefined);
    setSession({ ...session, tried: true });
    startSaving(async () => {
      try {
        // Die Kennung bleibt bis zum Erfolg gleich. So legt ein zweiter Versuch nichts doppelt an.
        const result = await saveExercise(owner, toDraft(session, fullMinutes, Intl.DateTimeFormat().resolvedOptions().timeZone));
        if ("error" in result) return setMessage({ tone: "bad", text: result.error });
        // Auch wenn die Seite inzwischen verlassen ist. Sonst käme derselbe Eintrag beim Zurückkehren noch einmal.
        if (current?.session.id === session.id) current = undefined;
        setSession(null);
        setMessage({ tone: "good", text: `${kinds[session.kind]}, ${minutesText(fullMinutes)}: steht im Tagebuch.` });
      } catch (error) {
        unstable_rethrow(error); // Weiterleitungen sind für Next.js auch Fehler.
        setMessage({ tone: "bad", text: OFFLINE });
      }
    });
  };

  // Wer durchhält, muss nichts mehr tippen.
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });
  useEffect(() => {
    if (state === "complete") latestSave.current();
  }, [state]);

  // Nach dem Flugmodus oder Entsperren klappt es ohne Tippen. „Online“ heißt noch nicht verbunden, deshalb erst eine kleine Probe.
  const offline = message?.text === OFFLINE;
  useEffect(() => {
    if (!offline) return;
    let stopped = false;
    let timer = setTimeout(probe, 3_000);
    async function probe() {
      try {
        await fetch("/icon.svg", { method: "HEAD", cache: "no-store" });
      } catch {
        if (!stopped) timer = setTimeout(probe, 3_000);
        return;
      }
      if (!stopped) latestSave.current();
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [offline]);

  const start = () => {
    const startedAt = Date.now();
    setMessage(undefined);
    setNow(startedAt);
    setSession({ id: crypto.randomUUID(), kind, minutes, startedAt, stoppedAt: null });
  };
  const stop = () => {
    const stoppedAt = Date.now();
    const stopped = { ...session!, stoppedAt };
    if (sessionAt(stopped, stoppedAt).fullMinutes > 0) return setSession(stopped);
    setSession(null);
    setMessage({ tone: "info", text: "Beendet. Unter einer Minute wird nichts gespeichert." });
  };
  const discard = () => {
    // Beim gescheiterten Speichern kann der Eintrag angekommen und nur die Antwort verloren gegangen sein.
    const text = session?.tried ? "Verworfen. Sieh im Tagebuch nach, ob der Eintrag trotzdem angekommen ist." : "Verworfen. Im Tagebuch steht nichts davon.";
    setSession(null);
    setMessage({ tone: "info", text });
  };

  return (
    <div className={styles.view} ref={view} tabIndex={-1} role="group" aria-label={session ? kinds[session.kind] : "Übung wählen"}>
      {/* Oben, denn unten läge die Meldung auf dem iPhone hinter der Leiste. */}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {!session && message?.tone === "good" && <Actions><ButtonLink href="/tagebuch">Zum Tagebuch</ButtonLink></Actions>}

      {!session && (
        <WhenReady>
          <Choices legend="Was möchtest du machen?" name="kind" options={Object.entries(kinds).map(([value, label]) => ({ value: value as Kind, label }))} chosen={kind} onChoose={setKind} />
          <Choices legend="Wie lange?" name="minutes" options={DURATIONS.map((value) => ({ value, label: minutesText(value) }))} chosen={minutes} onChoose={setMinutes} />
          <Actions><Button look="primary" onClick={start}>Starten</Button></Actions>
        </WhenReady>
      )}

      {session && running && (
        <>
          <div className={styles.stage} data-phase={session.kind === "breathing" ? phaseAt(elapsed) : undefined}>
            <span className={styles.circle} aria-hidden="true" />
            <div>
              {session.kind === "breathing" && <p className={styles.phase} aria-live="polite">{phaseAt(elapsed) === "in" ? "Einatmen" : "Ausatmen"}</p>}
              <p className={styles.left} role="timer" aria-label="Restzeit">{clockText(session.minutes * 60_000 - elapsed)}</p>
            </div>
          </div>
          <Actions><Button onClick={stop}>Beenden</Button></Actions>
          {session.kind === "breathing" && <p className={styles.hint}>Atme so, wie es dir angenehm ist. Wird dir schwindelig, hör auf und atme normal weiter.</p>}
        </>
      )}

      {session && !running && (
        <>
          <p className={styles.result}>{minutesText(fullMinutes)} {kinds[session.kind]}</p>
          {(state === "stopped" || message || pending) && (
            <Actions>
              <Button look="primary" pending={pending} onClick={save}>{message?.tone === "bad" ? "Noch einmal versuchen" : "Im Tagebuch speichern"}</Button>
              {!pending && <Button onClick={discard}>Verwerfen</Button>}
            </Actions>
          )}
        </>
      )}
    </div>
  );
}

function Choices<Value extends string | number>({ legend, name, options, chosen, onChoose }: {
  legend: string; name: string; options: { value: Value; label: string }[]; chosen: Value; onChoose: (value: Value) => void;
}) {
  return (
    <fieldset className={styles.choices}>
      <legend>{legend}</legend>
      <div>
        {options.map(({ value, label }) => (
          <label key={value}><input type="radio" name={name} checked={value === chosen} onChange={() => onChoose(value)} />{label}</label>
        ))}
      </div>
    </fieldset>
  );
}

/** Hält den Bildschirm an, solange die Übung läuft. Kann oder will das Gerät nicht, stimmt die Zeit trotzdem. */
function useScreenOn(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const granted = await navigator.wakeLock?.request("screen");
        if (stopped) await granted?.release();
        else lock = granted;
      } catch {
        // Etwa im Stromsparmodus.
      }
    };
    request();
    // Beim Verlassen der App gibt das Gerät die Sperre von selbst frei.
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
