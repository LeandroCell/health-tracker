"use client";

import { useEffect, useRef } from "react";
import { prepare } from "../ui/grafik";
import styles from "./schlaf.module.css";
import { moonPath } from "./texte";

/** Eine Kugel mit Flecken und Kratern. Das Licht steht so, dass genau der Anteil `share` der Scheibe hell ist. */
const FRAGMENT = `precision highp float;
uniform float size, share;

vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 near = vec4(hash3(i).x, hash3(i + vec3(1, 0, 0)).x, hash3(i + vec3(0, 1, 0)).x, hash3(i + vec3(1, 1, 0)).x);
  vec4 far = vec4(hash3(i + vec3(0, 0, 1)).x, hash3(i + vec3(1, 0, 1)).x, hash3(i + vec3(0, 1, 1)).x, hash3(i + vec3(1, 1, 1)).x);
  vec4 z = mix(near, far, f.z);
  return mix(mix(z.x, z.y, f.x), mix(z.z, z.w, f.x), f.y);
}
float clouds(vec3 p) {
  float sum = 0.0, weight = 0.5;
  for (int i = 0; i < 5; i++) { sum += weight * noise(p); p = p * 2.03 + 7.1; weight *= 0.5; }
  return sum;
}
// Jede Zelle hat höchstens einen Krater. Zurück kommen die Neigung des Bodens und seine Helligkeit.
vec4 craters(vec3 n, float scale, float often) {
  vec3 p = n * scale, base = floor(p - 0.5);
  vec4 sum = vec4(0);
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    vec3 cell = base + vec3(mod(k, 2.0), mod(floor(k / 2.0), 2.0), floor(k / 4.0));
    vec3 r = hash3(cell + 40.0);
    if (r.z > often) continue;
    vec3 d = p - cell - 0.5 - (r - 0.5) * 0.6;
    float q = length(d) / mix(0.14, 0.46, r.x * r.x);
    if (q > 1.5) continue;
    float slope = q < 1.0 ? smoothstep(0.35, 0.95, q) : -0.7 * (1.0 - smoothstep(1.0, 1.5, q));
    sum.xyz += normalize(d) * slope;
    sum.w += exp(-pow((q - 1.0) * 5.0, 2.0)) * 0.5 - (1.0 - smoothstep(0.5, 1.0, q)) * 0.32;
  }
  return sum;
}

void main() {
  vec2 p = (gl_FragCoord.xy / size * 2.0 - 1.0) * 1.6;
  // Leicht gekippt, wie der Mond am Himmel meistens steht.
  p = mat2(0.951, 0.309, -0.309, 0.951) * p;
  float r = length(p);
  float phase = acos(clamp(2.0 * share - 1.0, -1.0, 1.0));
  vec3 sun = vec3(sin(phase), 0.0, cos(phase));
  vec3 color = vec3(0);
  float disc = 1.0 - smoothstep(1.0 - 4.0 / size, 1.0, r);

  if (disc > 0.0) {
    vec3 n = vec3(p, sqrt(max(1.0 - r * r, 0.0)));
    vec3 ground = n + vec3(3.1, 1.7, 5.2);
    vec4 relief = craters(ground, 2.6, 0.75) + 0.7 * craters(ground, 5.7, 0.7) + 0.45 * craters(ground, 12.0, 0.65);
    // Am Rand läge zu viel Gelände auf zu wenig Punkten, das flimmert.
    relief *= smoothstep(0.05, 0.5, n.z);
    float seas = smoothstep(0.42, 0.62, clouds(ground * 1.35));
    float albedo = mix(1.0, 0.66, seas) + 0.16 * (clouds(ground * 6.0) - 0.5) + 0.2 * relief.w;
    float facing = dot(n, sun);
    float light = smoothstep(-0.02, 0.5, dot(normalize(n - relief.xyz * 0.34), sun)) * smoothstep(-0.05, 0.05, facing);
    vec3 dust = mix(vec3(0.70, 0.72, 0.90), vec3(1.0, 0.975, 0.92), clamp(albedo, 0.0, 1.0));
    vec3 day = dust * (0.30 + 0.74 * albedo) * (0.80 + 0.20 * n.z);
    vec3 night = vec3(0.115, 0.125, 0.31) * (0.55 + 0.5 * albedo) + vec3(0.20, 0.22, 0.52) * pow(1.0 - n.z, 3.0) * 0.55;
    color = mix(night, day, light);
  }
  vec2 out2 = p / max(r, 0.001);
  float glow = exp(-max(r - 0.98, 0.0) * 4.6) * (0.10 + 0.46 * share) * (0.62 + 0.38 * dot(out2, vec2(sun.x, 0.0)));
  glow *= 1.0 - smoothstep(1.2, 1.58, r);
  gl_FragColor = vec4(color * disc + vec3(0.72, 0.76, 1.0) * glow * (1.0 - disc), disc + glow * (1.0 - disc));
}`;

/** Der einfache Mond, für den Kalender und für Geräte ohne Grafikkarte. */
export const FlatMoon = ({ share }: { share: number }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" /><path d={moonPath(share)} /></svg>
);

/** Der große Mond. Ändert sich `share`, wandert der Schatten dorthin. Danach steht er still und braucht keinen Strom. */
export function Moon({ share }: { share: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef(share);
  const wake = useRef(() => {});

  useEffect(() => {
    target.current = share;
    wake.current();
  }, [share]);

  useEffect(() => {
    const canvas = ref.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    canvas.width = canvas.height = Math.round(canvas.offsetWidth * Math.min(devicePixelRatio, 2));
    let paint: ((value: number) => void) | null = null;
    let shown = 0;
    let frame = 0;
    let before = 0;

    const draw = (now: number) => {
      frame = 0;
      if (!paint) return;
      const seconds = before ? Math.min((now - before) / 1000, 0.05) : 0;
      before = now;
      const left = target.current - shown;
      shown = calm.matches || Math.abs(left) < 0.0015 ? target.current : shown + left * (1 - Math.exp(-3.6 * seconds));
      paint(shown);
      canvas.dataset.drawn = "";
      if (shown !== target.current) frame = requestAnimationFrame(draw);
      else before = 0;
    };
    wake.current = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      const ready = prepare(canvas, FRAGMENT);
      if (!ready) return;
      const { gl, at } = ready;
      gl.uniform1f(at("size"), canvas.width);
      const place = at("share");
      paint = (value) => {
        gl.uniform1f(place, value);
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

    start();
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
    };
  }, []);

  return <div className={styles.moon} aria-hidden="true"><canvas ref={ref} /><FlatMoon share={share} /></div>;
}
