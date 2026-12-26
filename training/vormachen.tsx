"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../ui/symbole";
import { moves } from "./bewegungen";
import { exerciseLoad } from "./last";
import styles from "./training.module.css";
import { type Exercise } from "./uebungen";
import { videos } from "./videos";
import { drawMove } from "./zeichnung";

const CALM = "(prefers-reduced-motion: reduce)";
const useCalm = () => useSyncExternalStore((update) => {
  const query = matchMedia(CALM);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}, () => matchMedia(CALM).matches, () => true);

/** Macht die Übung vor, im Video oder mit der Figur. Läuft von selbst, außer jemand möchte weniger Bewegung. */
export function Demo({ exercise }: { exercise: Exercise }) {
  const calm = useCalm();
  const [choice, setChoice] = useState<boolean>();
  const playing = choice ?? !calm;
  const film = videos.has(exercise.key);
  return (
    <div className={styles.demo}>
      <div className={styles.screen}>
        {film ? <Film key={exercise.key} exercise={exercise} playing={playing} /> : <Figure key={exercise.key} exercise={exercise} playing={playing} />}
        <button type="button" className={styles.play} aria-label={playing ? "Vormachen anhalten" : "Vormachen abspielen"} onClick={() => setChoice(!playing)}><Icon name={playing ? "pause" : "play"} /></button>
      </div>
      {film && <p className={styles.credit}>Video: Goulart, <a href="https://wger.de" rel="noreferrer">wger.de</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" rel="noreferrer">CC BY-SA 4.0</a>, gekürzt</p>}
    </div>
  );
}

function Film({ exercise: { key, name }, playing }: { exercise: Exercise; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current!;
    // Verbietet das Gerät das Abspielen, etwa im Stromsparmodus, bleibt das Standbild.
    if (playing) void video.play().catch(() => {});
    else video.pause();
  }, [playing]);
  return <video ref={ref} src={`/uebungen/${key}.mp4`} poster={`/uebungen/${key}.jpg`} aria-label={`${name}, vorgemacht im Video`} muted loop playsInline preload="metadata" width={640} height={360} />;
}

function Figure({ exercise, playing }: { exercise: Exercise; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  /** Hält die Figur an, macht sie später an derselben Stelle weiter. */
  const clock = useRef<number | null>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const pen = canvas.getContext("2d");
    if (!pen) return;
    const load = exerciseLoad(exercise);
    const move = moves[exercise.key]!;
    // Das Standbild zeigt die Mitte der Übung, da ist am meisten zu erkennen.
    clock.current ??= move.pace * (move.poses.length > 1 ? 0.9 : 0);
    let [frame, before, visible] = [0, 0, true];
    const paint = () => drawMove(pen, exercise.key, load, clock.current!);
    const run = (now: number) => {
      clock.current! += before ? Math.min((now - before) / 1000, 0.1) : 0;
      before = now;
      paint();
      frame = playing && visible ? requestAnimationFrame(run) : 0;
    };
    const measure = new ResizeObserver(() => {
      const sharp = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(canvas.offsetWidth * sharp);
      canvas.height = Math.round(canvas.offsetHeight * sharp);
      if (canvas.width) paint();
    });
    // Außerhalb des Bildschirms wird nicht gezeichnet.
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry!.isIntersecting;
      before = 0;
      if (visible && playing && !frame) frame = requestAnimationFrame(run);
    });
    measure.observe(canvas);
    watch.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      measure.disconnect();
      watch.disconnect();
    };
  }, [exercise, playing]);
  return <canvas ref={ref} role="img" aria-label={`${exercise.name}, vorgemacht von einer Figur`} />;
}
