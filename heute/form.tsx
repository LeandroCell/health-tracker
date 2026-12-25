"use client";

import { useEffect, useRef } from "react";
import styles from "./heute.module.css";

/** Innen, Mitte, Rand. Innen ist es dunkel genug für weiße Schrift. Die mittlere Farbe steht auch in heute.module.css. */
const looks = {
  good: ["#04463f", "#0aa287", "#8df5c8"],
  normal: ["#24227c", "#5a57e0", "#9fd8ff"],
  low: ["#8a2a06", "#e0611a", "#ffd27d"],
  open: ["#46464e", "#84848e", "#d9d9e2"],
} as const;
export type Look = keyof typeof looks;

/** Zeichnet jeden Bildpunkt auf der Grafikkarte: Umriss aus den drei Werten, innen fließende Farbe, außen ein Schein. */
const FRAGMENT = `precision highp float;
uniform float size, time, beat, live, small, shift;
uniform vec3 inner, middle, edge, pull;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float sum = 0.0, weight = 0.5;
  for (int i = 0; i < 4; i++) { sum += weight * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; weight *= 0.5; }
  return sum;
}

float lobe(float angle, float center) {
  float d = abs(mod(angle - center + 3.14159, 6.28318) - 3.14159);
  return exp(-d * d / 0.42);
}
// Schlaf zieht oben links, der Ruhepuls oben rechts, HRV unten. Nach innen etwas weniger, damit die Schrift hineinpasst.
float outline(float angle) {
  vec3 reach = mix(vec3(0.22), vec3(0.27), step(0.0, pull)) * pull;
  float r = 0.92 + reach.x * lobe(angle, 2.55) + reach.y * lobe(angle, 0.59) + reach.z * lobe(angle, 4.712);
  r += live * (0.012 * sin(3.0 * angle + time * 0.7) + 0.009 * sin(5.0 * angle - time * 0.9));
  return r * (1.0 + 0.02 * beat) * mix(1.0, 0.86, small);
}

void main() {
  vec2 p = (gl_FragCoord.xy / size * 2.0 - 1.0) * 1.5;
  float dist = length(p);
  if (dist > 1.5) { gl_FragColor = vec4(0); return; }
  float d = dist / outline(atan(p.y, p.x));
  vec2 out2 = p / max(dist, 0.001);
  vec3 normal = normalize(vec3(out2 * d * d * 1.05, sqrt(max(1.0 - d * d, 0.0)) + 0.12));

  vec2 q = p * 0.95 + normal.xy * 0.35;
  float first = clouds(q + vec2(time * 0.05, -time * 0.04));
  float flow = clouds(q * 1.2 + first * 2.2 + vec2(-time * 0.06, time * 0.05) + 3.0);
  vec3 color = mix(inner, middle, smoothstep(0.28, 0.72, flow));
  color = mix(color, edge, smoothstep(0.55, 0.85, flow + 0.32 * pow(d, 3.0)) * 0.75);
  color = mix(color, mix(middle, edge, 0.55 + 0.45 * first), pow(d, 5.0) * 0.85);
  color = mix(color, inner, (1.0 - smoothstep(0.5, 0.93, d)) * 0.86);

  vec3 light = normalize(vec3(-0.5, 0.75, 0.75));
  color *= 0.86 + 0.3 * dot(normal, light);
  color += pow(max(dot(normal, normalize(light + vec3(0, 0, 1))), 0.0), 70.0) * 0.4;
  float rim = smoothstep(0.80, 0.93, d) * (1.0 - smoothstep(0.93, 0.995, d));
  color += rim * smoothstep(-0.2, 1.0, dot(out2, vec2(0.55, -0.83))) * edge * 0.55;
  color += rim * smoothstep(0.2, 1.0, dot(out2, vec2(-0.55, 0.83))) * 0.32;

  // Hinter der Schrift bleibt es dunkel, egal wie sich die Form gerade verzieht.
  color = mix(color, inner, 0.86 * (1.0 - smoothstep(0.34, 0.78, length((p + vec2(0.0, shift)) * vec2(1.0, 1.25)))));

  float inside = 1.0 - smoothstep(0.988, 1.0, d);
  vec2 below = p + vec2(0.0, 0.13);
  float glow = exp(-max(length(below) / outline(atan(below.y, below.x)) - 0.93, 0.0) * 5.2) * 0.42;
  glow *= (1.0 - smoothstep(1.2, 1.5, dist)) * mix(0.25, 1.0, live);
  gl_FragColor = vec4(color * inside + mix(middle, edge, 0.25) * (1.0 - inside) * glow, inside + (1.0 - inside) * glow);
}`;

const toRgb = (hex: string) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);

/** Bereitet das Zeichnen vor. Ohne WebGL kommt nichts zurück, dann bleibt die einfarbige Scheibe stehen. */
function prepare(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl || gl.isContextLost()) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0, 1); }"], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, canvas.width, canvas.height);
  return { gl, at: (name: string) => gl.getUniformLocation(program, name) };
}

/**
 * Die leuchtende Form. Alles, was sie zeigt, steht daneben auch als Text, deshalb wird sie nicht vorgelesen.
 * `sleep`, `pulse` und `hrv` ziehen sie von -1 (innen) bis 1 (außen). Sie schlägt im Ruhepuls `bpm`, ohne Wert fließt sie nur.
 * `shift` sagt, um wie viele Punkte die Schrift nach unten gerückt ist.
 */
export function Form({ look, sleep, pulse, hrv, bpm, shift, still = false, small = false }: {
  look: Look; sleep: number; pulse: number; hrv: number; bpm: number | null; shift: number; still?: boolean; small?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    // Schärfer sieht man bei weichen Verläufen nicht, es kostet nur Akku.
    canvas.width = canvas.height = Math.round(canvas.offsetWidth * Math.min(devicePixelRatio, 2));
    let paint: ((now: number) => void) | null = null;
    let frame = 0;
    let visible = true;

    const draw = (now: number) => {
      frame = 0;
      if (!paint) return;
      paint(now);
      canvas.dataset.drawn = "";
      if (visible && !still && !calm.matches) frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      const ready = prepare(canvas);
      if (!ready) return;
      const { gl, at } = ready;
      const [inner, middle, edge] = looks[look].map(toRgb);
      gl.uniform3fv(at("inner"), inner!);
      gl.uniform3fv(at("middle"), middle!);
      gl.uniform3fv(at("edge"), edge!);
      gl.uniform1f(at("size"), canvas.width);
      // 390 Punkte Breite sind in der Zeichnung 3 Einheiten.
      gl.uniform1f(at("shift"), shift / 130);
      gl.uniform1f(at("small"), small ? 1 : 0);
      gl.uniform1f(at("live"), still ? 0 : 1);
      const [time, beat, pull] = [at("time"), at("beat"), at("pull")];
      const begin = performance.now();
      paint = (now) => {
        const moving = !still && !calm.matches;
        const seconds = Math.max(0, now - begin) / 1000;
        // Erst rund, dann federt sie in ihre Form.
        const grown = moving ? 1 - Math.exp(-3.2 * seconds) * Math.cos(5 * seconds) : 1;
        const phase = ((seconds * (bpm ?? 0)) / 60) % 1;
        gl.uniform1f(time, moving ? seconds + 6 : 6);
        gl.uniform1f(beat, moving && bpm ? Math.exp(-9 * phase) + 0.45 * Math.exp(-60 * (phase - 0.24) ** 2) : 0);
        gl.uniform3f(pull, sleep * grown, pulse * grown, hrv * grown);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      wake();
    };
    // iOS nimmt Apps im Hintergrund die Grafikkarte weg und gibt sie später zurück.
    const lost = (event: Event) => {
      event.preventDefault();
      paint = null;
      delete canvas.dataset.drawn;
    };
    const watcher = new IntersectionObserver((entries) => {
      visible = entries.at(-1)!.isIntersecting;
      if (visible) wake();
    });

    start();
    watcher.observe(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    calm.addEventListener("change", wake);
    return () => {
      cancelAnimationFrame(frame);
      paint = null;
      watcher.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      calm.removeEventListener("change", wake);
    };
  }, [look, sleep, pulse, hrv, bpm, shift, still, small]);

  return <canvas ref={ref} className={styles.form} aria-hidden="true" />;
}
