"use client";

import { useEffect, useRef } from "react";
import { prepare } from "../ui/grafik";
import styles from "./ernaehrung.module.css";
import type { Shares } from "./protokoll";

/** Zeichnet jeden Bildpunkt auf der Grafikkarte: eine Zitrusscheibe im Gegenlicht, davor das Wasser. Die drei Farben stehen auch in ernaehrung.module.css. */
const FRAGMENT = `precision highp float;
uniform vec2 size;
uniform vec3 share;
uniform float full, energy, level, time;
const float TURN = 6.28318;

vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
// Abstand zur nächsten und zur zweitnächsten Zelle, dazu eine Zufallszahl je Zelle.
vec3 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float first = 8.0, second = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), h = hash2(i + g), d = g + 0.15 + 0.7 * h - f;
    float q = length(d);
    if (q < first) { second = first; first = q; id = h.x; } else second = min(second, q);
  }
  return vec3(first, second, id);
}

vec3 pulp(vec3 c, float angle, float r) {
  // Saftbläschen: schmal zur Mitte hin, länglich nach außen.
  vec3 v = cells(vec2(angle * TURN * 9.0, r * 5.2 + 0.6 * sin(angle * TURN * 9.0)));
  float wall = 1.0 - smoothstep(0.02, 0.2, v.y - v.x);
  vec3 deep = c * vec3(0.90, 0.62, 0.55), pale = mix(c, vec3(1.0, 0.97, 0.88), 0.6);
  vec3 color = mix(deep, c * 1.06, 0.25 + 0.75 * v.z);
  color = mix(color, pale, (1.0 - smoothstep(0.0, 0.42, v.x)) * 0.32);
  color = mix(color, pale, wall * 0.42);
  return color + pow(max(1.0 - v.x, 0.0), 14.0) * step(0.55, v.z) * 0.5;
}

vec4 slice(vec2 p) {
  float r = length(p);
  if (r > 1.01) return vec4(0);
  float angle = fract(atan(p.x, p.y) / TURN + 1.0);
  vec3 pith = vec3(1.0, 0.94, 0.80);
  vec4 color = vec4(pith, mix(0.13, 1.0, full));

  // Ein Stück Frucht je Anteil, in Segmente geteilt. Ohne Werte bleiben zehn leere Kammern.
  float start = 0.0, width = 1.0, count = 10.0;
  vec3 c = vec3(0.60, 0.82, 0.86);
  if (full > 0.0) {
    if (angle < share.x) { width = share.x; c = vec3(1.0, 0.36, 0.47); }
    else if (angle < share.x + share.y) { start = share.x; width = share.y; c = vec3(1.0, 0.83, 0.20); }
    else { start = share.x + share.y; width = max(1.0 - start, 0.0001); c = vec3(1.0, 0.54, 0.10); }
    count = max(1.0, floor(width * 11.0 + 0.5));
  }
  float f = fract((angle - start) / width * count);
  float side = min(f, 1.0 - f) * width / count * TURN * r;
  float inside = smoothstep(0.0, 0.014, smin(smin(side - 0.017, 0.845 - r, 0.09), r - 0.10, 0.07));
  if (inside > 0.0) {
    vec4 fruit = vec4(pulp(c, angle, r), 1.0);
    // Von hinten kommt Licht durch, zur Mitte hin mehr.
    fruit.rgb = mix(fruit.rgb, mix(c, vec3(1.0, 0.97, 0.85), 0.55), 0.30 * (1.0 - smoothstep(0.1, 0.8, r)));
    color = mix(color, mix(vec4(c, 0.10), fruit, full), inside);
  }

  // Schale: Der leuchtende Teil ist die Energie.
  float peel = smoothstep(0.905, 0.920, r);
  float on = energy >= 0.999 ? 1.0 : step(0.001, energy) * (1.0 - smoothstep(energy - 0.002, energy + 0.002, angle));
  vec3 pore = cells(p * 26.0);
  float dome = 1.0 - pow(abs(r - 0.955) / 0.05, 2.0);
  vec3 zest = mix(vec3(0.93, 0.36, 0.02), vec3(1.0, 0.68, 0.16), 0.45 * dome + 0.4 * pore.z) + 0.28 * dome * (1.0 - smoothstep(0.0, 0.35, pore.x));
  color = mix(color, mix(vec4(0.62, 0.84, 0.88, 0.20), vec4(zest, 1.0), on), peel);

  color.rgb *= 0.92 + 0.16 * dot(p, normalize(vec2(-0.5, 0.75)));
  color.a *= 1.0 - smoothstep(0.990, 1.004, r);
  return color;
}

void main() {
  vec2 spot = gl_FragCoord.xy / size.y;
  float middle = size.x / size.y * 0.5;
  vec2 p = (spot - vec2(middle, 0.5)) / 0.405;
  float wave = 0.0055 * sin(spot.x * 9.0 + time * 1.1) + 0.0035 * sin(spot.x * 19.0 - time * 1.7);
  float surface = level * 0.86 + wave * smoothstep(0.0, 0.05, level);
  float depth = surface - spot.y;
  float under = level > 0.002 ? smoothstep(0.0, 0.005, depth) : 0.0;

  // Unter Wasser bricht sich das Licht.
  vec2 bent = p + under * vec2(0.014 * sin(p.y * 10.0 + time * 1.2) + 0.02, 0.0);
  vec4 fruit = slice(bent);
  float r = length(p);
  vec3 warm = share.x * vec3(1.0, 0.36, 0.42) + share.y * vec3(1.0, 0.80, 0.25) + share.z * vec3(1.0, 0.52, 0.12);
  float glow = exp(-max(r - 0.9, 0.0) * 3.4) * 0.50 * full * smoothstep(0.0, 0.16, spot.y) * smoothstep(1.0, 0.84, spot.y);
  vec4 color = vec4(warm * glow, glow);
  color = vec4(fruit.rgb * fruit.a, fruit.a) + color * (1.0 - fruit.a);

  if (under > 0.0) {
    float down = clamp(depth / max(surface, 0.05), 0.0, 1.0);
    vec3 water = mix(vec3(0.24, 0.72, 0.86), vec3(0.05, 0.36, 0.52), smoothstep(0.0, 0.7, down));
    float light = cells(vec2(spot.x * 5.0 + 0.4 * sin(time * 0.35), spot.y * 8.0 - time * 0.10)).x;
    water += 0.20 * smoothstep(0.45, 0.95, light) * (1.0 - down);
    // Nach unten läuft das Wasser in die Fläche darunter aus.
    float thick = under * 0.56 * smoothstep(0.0, 0.16, spot.y);
    color = vec4(water * thick, thick) + color * (1.0 - thick);
    float line = under * (1.0 - smoothstep(0.004, 0.012, depth)) * 0.75;
    color = vec4(vec3(0.86, 0.98, 1.0) * line, line) + color * (1.0 - line);
  }
  gl_FragColor = color;
}`;

const LENGTH = 6;
type Props = {
  shares: Shares | null;
  /** Anteil der Energie am Ziel, von 0 bis 1. */
  energy: number;
  /** Wasserstand von 0 bis 1. */
  level: number;
};

/** Der Tag als Zitrusscheibe im Wasserglas. Alles, was sie zeigt, steht daneben als Text, deshalb wird sie nicht vorgelesen. */
export function Slice({ shares, energy, level }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef([0, 0, 1, 0, 0, 0]);
  const wake = useRef(() => {});

  useEffect(() => {
    // Verschwinden die Werte, verblasst die Scheibe in ihrer letzten Aufteilung.
    const [p, f, c] = shares ? [shares.protein, shares.fat, shares.carbohydrates] : target.current;
    target.current = [p!, f!, c!, shares ? 1 : 0, energy, level];
    wake.current();
  }, [shares, energy, level]);

  useEffect(() => {
    const canvas = ref.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let paint: ((now: number) => void) | null = null;
    let resize = () => false;
    let shown: number[] | null = null;
    let frame = 0;
    let before = 0;
    let visible = true;

    const draw = (now: number) => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!paint) return;
      const seconds = before ? Math.min((now - before) / 1000, 0.05) : 0;
      before = now;
      const goal = target.current;
      // Beim Öffnen steigt nur der Pegel und die Schale wächst, die Frucht ist schon da.
      shown ??= [...goal.slice(0, 4), 0, 0];
      const step = calm.matches ? 1 : 1 - Math.exp(-3.4 * seconds);
      let settled = true;
      for (let at = 0; at < LENGTH; at++) {
        const left = goal[at]! - shown[at]!;
        if (Math.abs(left) < 0.001) shown[at] = goal[at]!;
        else {
          shown[at]! += left * step;
          settled &&= step === 1;
        }
      }
      paint(calm.matches ? 0 : now / 1000 % 3600);
      canvas.dataset.drawn = "";
      // Nur Wasser bewegt sich weiter. Ohne kostet das Bild danach keinen Strom.
      if (visible && !(settled && (calm.matches || goal[5] === 0))) frame = requestAnimationFrame(draw);
      else before = 0;
    };
    wake.current = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      const ready = prepare(canvas, FRAGMENT);
      if (!ready) return;
      const { gl, at } = ready;
      const [size, share, full, energy, level, time] = ["size", "share", "full", "energy", "level", "time"].map(at);
      resize = () => {
        const sharp = Math.min(devicePixelRatio, 2);
        const [width, height] = [Math.round(canvas.offsetWidth * sharp), Math.round(canvas.offsetHeight * sharp)];
        if (canvas.width === width && canvas.height === height) return false;
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(size!, width, height);
        return true;
      };
      // Nach einem Verlust ist die Größe gleich, die Angabe im Programm aber weg.
      canvas.width = 0;
      resize();
      paint = (now) => {
        const [p, f, c, whole, peel, height] = shown!;
        gl.uniform3f(share!, p!, f!, c!);
        gl.uniform1f(full!, whole!);
        gl.uniform1f(energy!, peel!);
        gl.uniform1f(level!, height!);
        gl.uniform1f(time!, now);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      wake.current();
    };
    // iOS nimmt Apps im Hintergrund die Grafikkarte weg und gibt sie später zurück.
    const lost = (event: Event) => {
      event.preventDefault();
      paint = null;
      delete canvas.dataset.drawn;
    };
    const watcher = new IntersectionObserver((entries) => {
      visible = entries.at(-1)!.isIntersecting;
      if (visible) wake.current();
    });
    const measure = new ResizeObserver(() => {
      // Eine neue Größe leert die Fläche. Bis zum nächsten Bild bliebe sie sonst leer.
      if (paint && resize() && shown) draw(performance.now());
    });
    const settle = () => wake.current();

    start();
    watcher.observe(canvas);
    measure.observe(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    calm.addEventListener("change", settle);
    return () => {
      cancelAnimationFrame(frame);
      paint = null;
      wake.current = () => {};
      watcher.disconnect();
      measure.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      calm.removeEventListener("change", settle);
      // Browser erlauben nur wenige Zeichenflächen zugleich.
      setTimeout(() => canvas.isConnected || canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext());
    };
  }, []);

  return (
    <div className={styles.scene} aria-hidden="true">
      <canvas ref={ref} />
      <SmallSlice shares={shares} />
    </div>
  );
}

/** Dieselbe Scheibe in klein und ohne Grafikkarte: vor jedem Eintrag, und groß, solange die gezeichnete fehlt. */
export function SmallSlice({ shares }: { shares: Shares | null }) {
  const first = shares ? shares.protein * 100 : 0;
  const second = shares ? first + shares.fat * 100 : 0;
  return (
    <span className={styles.slice} data-empty={shares ? undefined : ""} aria-hidden="true"
      style={shares ? { backgroundImage: `conic-gradient(var(--protein) ${first}%, var(--fat) ${first}% ${second}%, var(--carbs) ${second}%)` } : undefined} />
  );
}
