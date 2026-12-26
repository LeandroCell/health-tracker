"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { prepare, toRgb } from "../ui/grafik";
import { Icon } from "../ui/symbole";
import styles from "./bericht.module.css";
import type { Horizon } from "./horizont";

/** Oben, Mitte, am Horizont, Licht, Wasser. Oben ist es dunkel genug für weiße Schrift. Dieselben Farben stehen in bericht.module.css. */
const skies = {
  morning: ["#1d3a86", "#6f79d8", "#ffb48f", "#ffe2b0", "#1a2466"],
  evening: ["#1b1a55", "#7a3f9c", "#ff8a66", "#ffc27a", "#1c1547"],
  night: ["#0b0d2e", "#1d1f57", "#3f3a86", "#8f8be0", "#0b0c2c"],
} as const;

/** Himmel mit Wolkenschleiern, Licht um die Sonne und Wasser, in dem sie sich spiegelt. */
const FRAGMENT = `precision highp float;
uniform vec2 size, sun;
uniform float level, time, up, reach;
uniform vec3 top, middle, low, light, water;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float sum = 0.0, weight = 0.5;
  for (int i = 0; i < 5; i++) { sum += weight * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; weight *= 0.5; }
  return sum;
}

void main() {
  vec2 p = gl_FragCoord.xy / size;
  float wide = size.x / size.y;
  vec2 away = (p - sun) * vec2(wide, 1.0);
  float dist = length(away);
  float shine = 0.35 + 0.65 * up;
  vec3 color;
  if (p.y >= level) {
    float h = min(1.0, (p.y - level) / (1.0 - level) / reach);
    color = mix(low, middle, smoothstep(0.0, 0.5, h));
    color = mix(color, top, smoothstep(0.28, 0.72, h));
    float veil = clouds(vec2(p.x * wide * 1.3 + time * 0.012, p.y * 5.0 + 2.0));
    float band = smoothstep(0.42, 0.8, veil) * (1.0 - smoothstep(0.15, 0.75, h));
    color = mix(color, light, band * 0.55 * exp(-dist * 1.1));
    color += light * shine * (0.55 * exp(-dist * 7.0) + 0.28 * exp(-dist * 2.4)) * (1.0 - smoothstep(0.45, 0.85, h));
    // Sterne erst, wenn die Sonne weg ist.
    vec2 cell = floor(gl_FragCoord.xy / size.y * 90.0);
    float star = step(0.985, hash(cell)) * smoothstep(0.35, 0.0, length(fract(gl_FragCoord.xy / size.y * 90.0) - 0.5));
    color += star * (1.0 - smoothstep(0.0, 0.3, up)) * h * 0.8;
  } else {
    float d = (level - p.y) / level;
    color = mix(mix(water, low, 0.42), water, smoothstep(0.0, 0.3, d));
    color *= 1.0 - 0.45 * d;
    float ripple = noise(vec2(p.x * wide * 7.0 + time * 0.15, d * 46.0 - time * 0.5));
    float path = exp(-abs(away.x) * (7.0 - 4.0 * d)) * exp(-d * 3.4);
    color += light * shine * path * smoothstep(0.35, 0.8, ripple) * 0.75;
    color += low * exp(-d * 26.0) * 0.25;
  }
  gl_FragColor = vec4(color + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

/** Wie hoch die Sonne steht, bestimmt die Farben: Am späten Abend wird es Nacht. */
const paletteOf = (part: "morning" | "evening", up: number) => {
  const day = part === "morning" ? 1 : Math.min(1, up / 0.35);
  return skies[part].map((color, index) => toRgb(color).map((value, channel) => value * day + toRgb(skies.night[index]!)[channel]! * (1 - day)));
};

/**
 * Das Bild eines Berichts mit seinem Text (`children`). Was es zeigt, steht in `label` und in den Zeilen darunter.
 * `small` ist die Karte auf „Heute“: ohne Uhrzeiten und Punkte, und sie bewegt sich nicht.
 */
export function Skyline({ part, horizon: { level, sun, water, path, rest, marks, dots }, label, small = false, children }: {
  part: "morning" | "evening"; horizon: Horizon; label: string; small?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const view = useRef({ level, sun });
  const redraw = useRef<() => void>(undefined);

  // Kommt man in die App zurück, steht die Sonne etwas weiter. Dann ändern sich nur die Zahlen, das Bild bleibt stehen.
  useEffect(() => {
    view.current = { level, sun: { x: sun.x, y: sun.y, up: sun.up } };
    redraw.current?.();
  }, [level, sun.x, sun.y, sun.up]);

  useEffect(() => {
    const canvas = ref.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const begin = performance.now();
    let ready: ReturnType<typeof prepare> = null;
    let [frame, visible] = [0, true];

    const paint = (now: number) => {
      if (!ready) return;
      const { gl, at } = ready;
      const { level: horizon, sun: place } = view.current;
      ["top", "middle", "low", "light", "water"].forEach((name, index) => gl.uniform3fv(at(name), paletteOf(part, place.up)[index]!));
      gl.uniform2f(at("size"), canvas.width, canvas.height);
      gl.uniform2f(at("sun"), place.x / 100, 1 - place.y / 100);
      gl.uniform1f(at("level"), 1 - horizon / 100);
      gl.uniform1f(at("up"), place.up);
      // Auf der Karte steht die Schrift näher am Horizont, deshalb wird es dort früher dunkel.
      gl.uniform1f(at("reach"), small ? 0.52 : 1);
      gl.uniform1f(at("time"), small || calm.matches ? 20 : 20 + Math.max(0, now - begin) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.dataset.drawn = "";
    };
    const draw = (now: number) => {
      paint(now);
      frame = ready && visible && !small && !calm.matches ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => { frame ||= requestAnimationFrame(draw); };
    const start = () => {
      ready = prepare(canvas, FRAGMENT);
      wake();
    };
    // Eine neue Größe leert die Fläche. Gezeichnet wird deshalb sofort, sonst blitzt der Verlauf darunter auf.
    const fit = () => {
      const scale = Math.min(devicePixelRatio, 2);
      const [width, height] = [Math.round(canvas.offsetWidth * scale), Math.round(canvas.offsetHeight * scale)];
      if (canvas.width === width && canvas.height === height) return;
      [canvas.width, canvas.height] = [width, height];
      ready?.gl.viewport(0, 0, width, height);
      paint(performance.now());
    };
    // iOS nimmt Apps im Hintergrund die Grafikkarte weg und gibt sie später zurück.
    const lost = (event: Event) => {
      event.preventDefault();
      ready = null;
      delete canvas.dataset.drawn;
    };
    const watcher = new IntersectionObserver((entries) => {
      visible = entries.at(-1)!.isIntersecting;
      if (visible) wake();
    });
    const resized = new ResizeObserver(fit);

    fit();
    start();
    redraw.current = wake;
    resized.observe(canvas);
    watcher.observe(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    calm.addEventListener("change", wake);
    return () => {
      cancelAnimationFrame(frame);
      redraw.current = undefined;
      watcher.disconnect();
      resized.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      calm.removeEventListener("change", wake);
      // Browser erlauben nur wenige Zeichenflächen zugleich.
      const gl = ready?.gl;
      setTimeout(() => canvas.isConnected || gl?.getExtension("WEBGL_lose_context")?.loseContext());
    };
  }, [part, small]);

  const place = (x: number, y: number) => ({ left: `${x}%`, top: `${y}%` });
  return (
    <div className={styles.sky} data-part={part} data-night={sun.up < 0.18 || undefined} data-small={small || undefined}>
      <canvas ref={ref} aria-hidden="true" />
      <div className={styles.scene} {...(small ? { "aria-hidden": true } : { role: "img", "aria-label": label })}>
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`tiefe-${part}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={level * 10} y2={level * 10 + (small ? 240 : 300)}>
              <stop offset="0" stopColor="#ffd9b8" />
              <stop offset="0.45" stopColor="#a596ff" />
              <stop offset="1" stopColor="#f3d6ff" />
            </linearGradient>
          </defs>
          {water && <path className={styles.water} d={`${water}Z`} style={{ fill: `url(#tiefe-${part})` }} />}
          {water && <path className={styles.line} d={water} style={{ stroke: `url(#tiefe-${part})` }} />}
          {rest && <path className={styles.rest} d={rest} />}
          <path className={styles.path} d={path} />
        </svg>
        {sun.up > 0 && <i className={styles.sun} style={place(sun.x, sun.y)} />}
        {!small && dots.map(({ x, y, icon, count }) => <span key={x} className={styles.dot} style={place(x, y)}>{count > 1 ? count : <Icon name={icon} />}</span>)}
        {!small && marks.map(({ x, text }) => <span key={text + x} className={styles.mark} style={place(x, level)} data-edge={x < 12 ? "start" : undefined}>{text}</span>)}
      </div>
      <div className={styles.words}>{children}</div>
    </div>
  );
}
