"use client";

import { useEffect, useRef, useState } from "react";
import { prepare, toRgb } from "../ui/grafik";
import { MARBLE } from "./marmor";
import styles from "./papier.module.css";
import { type Drop, MOST, type Spot, outline, spotsOf } from "./tropfen";

/** Mehr Bildpunkte sieht man bei fließender Tinte nicht, sie kosten nur Akku. */
const MOST_PIXELS = 700_000;
const FEWEST_PIXELS = 60_000;
/** Ab hier gilt ein Bild als langsam. */
const SLOW_MS = 45;
/** So viele langsame Bilder in Folge, die zusammen so lange dauern, dürfen es sein. Danach zeichnet das Gerät gröber. */
const SLOW_FRAMES = 3;
const SLOW_SUM_MS = 400;
/** So lange darf auch die gröbste Stufe ruckeln. Ein kurzer Aussetzer hält das Wasser nicht für immer an. */
const GIVE_UP_MS = 2_000;
/** So lange bewegt sich das Wasser nach der letzten Berührung, danach kommt es zur Ruhe und braucht keinen Strom mehr. */
const FLOWS_MS = 9_000;
const CALMS_MS = 4_000;
/** Dem Gerät ist auch die gröbste Stufe zu viel. Gilt, bis die App neu lädt: Sonst finge jede Seite wieder ruckelnd an. */
let tooSlow = false;

type Shown = { x: number; y: number; turn: number; radius: number; speed: number; from: number; ink: number[]; count: number; height: number; goal: Spot };
const colors = ({ ink }: Spot) => ink.flatMap(toRgb);

/**
 * Das Blatt mit allen Tropfen, der neueste zuerst. Alles darauf steht auch in der Liste darunter, deshalb wird es nicht vorgelesen.
 * `splash` ist die Kennung des Eintrags, der gerade gespeichert wurde: Er federt einmal nach.
 */
export function Paper({ drops, splash }: { drops: Drop[]; splash?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const control = useRef<{ show: (drops: Drop[]) => void; kick: (id: string) => void } | null>(null);
  const [plain, setPlain] = useState(false);
  const content = JSON.stringify(drops.slice(0, MOST));

  useEffect(() => {
    const canvas = ref.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const still = () => calm.matches || tooSlow;
    const shown = new Map<string, Shown>();
    const finger = { x: 0, y: 0, dx: 0, dy: 0 };
    let wanted: Drop[] = [];
    let order: string[] = [];
    let paint: (() => void) | null = null;
    let [frame, last, time, touched, visible, wide, budget, slow, waited] = [0, 0, 6, performance.now(), true, 1, MOST_PIXELS, 0, 0];

    /** Rechnet einen Schritt weiter. Wahr, solange sich noch etwas bewegt. */
    const move = (now: number) => {
      // Der Zeitstempel des Bildes kann vor dem Wecken liegen, rückwärts läuft hier aber nichts.
      const step = Math.min(Math.max(0, now - last) / 1000, 0.5);
      const ease = still() ? 1 : 1 - Math.exp(-7 * step);
      const flow = still() ? 0 : Math.min(1, Math.max(0, 1 - (now - touched - FLOWS_MS) / CALMS_MS));
      last = now;
      time += step * flow;
      let moving = flow > 0;
      for (const [id, drop] of shown) {
        const { goal } = drop;
        const target = order.includes(id) ? goal.radius : 0;
        if (now < drop.from) moving = true;
        else if (still()) Object.assign(drop, { radius: target, speed: 0 });
        else {
          // Eine Feder, damit der Tropfen beim Auftreffen kurz nachgibt. In kleinen Schritten, denn bei wenigen Bildern schaukelt sie sich sonst auf.
          const parts = Math.max(1, Math.ceil(step / 0.02));
          for (let part = 0; part < parts; part++) {
            drop.speed += ((target - drop.radius) * 90 - drop.speed * 11) * (step / parts);
            drop.radius = Math.max(0, drop.radius + (drop.speed * step) / parts);
          }
        }
        drop.x += (goal.x - drop.x) * ease;
        drop.y += (goal.y - drop.y) * ease;
        colors(goal).forEach((value, index) => (drop.ink[index]! += (value - drop.ink[index]!) * ease));
        // Der Rand schließt sich nur mit ganzen Wellen. Deshalb glättet er sich, bevor er die Zahl wechselt.
        const height = drop.count === goal.waves.count ? goal.waves.height : 0;
        drop.height += (height - drop.height) * ease;
        if (drop.height < 0.003) drop.count = goal.waves.count;
        if (Math.abs(target - drop.radius) + Math.abs(drop.speed) + Math.hypot(goal.x - drop.x, goal.y - drop.y) + Math.abs(goal.waves.height - drop.height) > 0.002) moving = true;
        else if (!target) shown.delete(id);
      }
      const back = Math.exp(-2.4 * step);
      finger.dx *= back;
      finger.dy *= back;
      return moving || Math.hypot(finger.dx, finger.dy) > 0.002;
    };

    const draw = (now: number) => {
      frame = 0;
      if (!paint) return;
      const took = now - last;
      [slow, waited] = took > SLOW_MS ? [slow + 1, waited + took] : [0, 0];
      if (budget <= FEWEST_PIXELS) tooSlow ||= slow >= SLOW_FRAMES && waited > GIVE_UP_MS;
      else if (slow >= SLOW_FRAMES && waited > SLOW_SUM_MS) {
        // Je langsamer, desto gröber, sonst hängt die Seite sekundenlang, bis es passt. Gerechnet wird von dem aus, was wirklich gezeichnet wird.
        budget = Math.max(FEWEST_PIXELS, canvas.width * canvas.height * Math.min(0.5, (SLOW_MS * slow) / waited));
        [slow, waited] = [0, 0];
        fit();
      }
      const moving = move(now);
      paint();
      canvas.dataset.drawn = "";
      if (moving && visible) frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      if (frame) return;
      [last, slow, waited] = [performance.now(), 0, 0];
      frame = requestAnimationFrame(draw);
    };
    const stir = () => {
      touched = performance.now();
      wake();
    };

    const place = () => {
      const spots = spotsOf(wanted, wide);
      order = spots.map(({ id }) => id);
      const now = performance.now();
      const isFirst = shown.size === 0;
      spots.forEach((goal, index) => {
        const drop = shown.get(goal.id);
        if (drop) drop.goal = goal;
        // Beim Öffnen fallen die Tropfen in der Reihenfolge der Einträge, der älteste zuerst.
        else shown.set(goal.id, { x: goal.x, y: goal.y, turn: goal.turn, radius: 0, speed: 0, from: isFirst && !still() ? now + 150 + (spots.length - 1 - index) * 80 : now, ink: colors(goal), count: goal.waves.count, height: goal.waves.height, goal });
      });
      stir();
    };

    const fit = () => {
      const scale = Math.min(devicePixelRatio, 2, Math.sqrt(budget / Math.max(1, canvas.offsetWidth * canvas.offsetHeight)));
      canvas.width = Math.max(1, Math.round(canvas.offsetWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.offsetHeight * scale));
      wide = canvas.offsetWidth / Math.max(1, canvas.offsetHeight);
    };

    const start = () => {
      paint = null;
      fit();
      const ready = prepare(canvas, MARBLE);
      setPlain(!ready);
      if (!ready) return;
      const { gl, at } = ready;
      const [spot, deep, full, pale] = [4, 4, 4, 3].map((count) => new Float32Array(MOST * count)) as [Float32Array, Float32Array, Float32Array, Float32Array];
      const places = Object.fromEntries(["size", "time", "spot", "deep", "full", "pale", "finger"].map((name) => [name, at(name)]));
      paint = () => {
        // Was gerade verschwindet, liegt unter allem anderen.
        const ids = [...order, ...[...shown.keys()].filter((id) => !order.includes(id))];
        spot.fill(0);
        ids.slice(0, MOST).forEach((id, index) => {
          const { x, y, radius, turn, ink, count, height } = shown.get(id)!;
          spot.set([x, y, radius, turn], index * 4);
          deep.set([ink[0]!, ink[1]!, ink[2]!, height], index * 4);
          full.set([ink[3]!, ink[4]!, ink[5]!, count], index * 4);
          pale.set(ink.slice(6), index * 3);
        });
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(places.size!, canvas.width, canvas.height);
        gl.uniform1f(places.time!, time);
        gl.uniform4fv(places.spot!, spot);
        gl.uniform4fv(places.deep!, deep);
        gl.uniform4fv(places.full!, full);
        gl.uniform3fv(places.pale!, pale);
        gl.uniform4f(places.finger!, finger.x, finger.y, finger.dx, finger.dy);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      place();
    };

    // Der Finger zieht die Tinte mit. Nach oben und unten scrollt er weiter die Seite.
    let before: PointerEvent | null = null;
    const leave = () => (before = null);
    const drag = (event: PointerEvent) => {
      const from = before?.pointerId === event.pointerId ? before : event;
      before = event;
      if (still()) return;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const [x, y] = [(((event.clientX - left) / width) * 2 - 1) * wide, 1 - ((event.clientY - top) / height) * 2];
      const [dx, dy] = [finger.dx + ((event.clientX - from.clientX) / width) * 2 * wide, finger.dy - ((event.clientY - from.clientY) / height) * 2];
      const limit = Math.min(1, 0.55 / Math.max(0.001, Math.hypot(dx, dy)));
      Object.assign(finger, { x, y, dx: dx * limit, dy: dy * limit });
      stir();
    };
    // iOS nimmt Apps im Hintergrund die Grafikkarte weg und gibt sie später zurück.
    const lost = (event: Event) => {
      event.preventDefault();
      paint = null;
      delete canvas.dataset.drawn;
    };
    const watcher = new IntersectionObserver((entries) => {
      visible = entries.at(-1)!.isIntersecting;
      if (visible) stir();
    });
    let width = canvas.offsetWidth;
    const resized = new ResizeObserver(() => {
      if (canvas.offsetWidth === width || !canvas.offsetWidth) return;
      width = canvas.offsetWidth;
      fit();
      place();
      paint?.();
    });

    control.current = {
      show: (next) => {
        wanted = next;
        place();
      },
      kick: (id) => {
        const drop = shown.get(id);
        if (drop) drop.speed += 2.2 * drop.goal.radius;
        stir();
      },
    };
    start();
    watcher.observe(canvas);
    resized.observe(canvas);
    canvas.addEventListener("pointermove", drag);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    calm.addEventListener("change", stir);
    return () => {
      cancelAnimationFrame(frame);
      paint = null;
      control.current = null;
      watcher.disconnect();
      resized.disconnect();
      canvas.removeEventListener("pointermove", drag);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      calm.removeEventListener("change", stir);
    };
  }, []);

  useEffect(() => control.current?.show(JSON.parse(content) as Drop[]), [content]);
  useEffect(() => {
    if (splash) control.current?.kick(splash);
  }, [splash]);

  return (
    <div className={styles.paper} aria-hidden="true">
      <canvas ref={ref} hidden={plain} />
      {/* Ohne Grafikkarte liegen die Tropfen einfach nebeneinander. */}
      {plain && (
        <svg viewBox="-1.13 -1 2.26 2" preserveAspectRatio="xMidYMid slice">
          {spotsOf(drops, 1.13).toReversed().map(({ id, x, y, radius, ink }) => {
            const { stress } = drops.find((drop) => drop.id === id)!;
            return <path key={id} d={outline(stress)} fill={ink[1]} stroke={ink[0]} strokeWidth="3" transform={`translate(${x} ${-y}) scale(${radius / 40})`} />;
          })}
        </svg>
      )}
    </div>
  );
}
