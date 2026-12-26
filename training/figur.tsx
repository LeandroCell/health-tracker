"use client";

import { type MouseEvent, useEffect, useRef } from "react";
import { prepare } from "../ui/grafik";
import { APART, GROUND, HEIGHT, muscleAt, shapes } from "./koerper";
import { type Load, type Muscle, muscleKeys } from "./muskeln";
import styles from "./figur.module.css";

const f = (value: number) => value.toFixed(3);
// Ein Körper aus dunklem Glas. Jeder Muskel ist eine Spindel mit Fasern, die von innen glüht.
// Die Muskeln kommen als Zahlen und laufen durch eine Schleife. Stünde jeder einzeln im Programm, bräuchte die Grafikkarte Sekunden, um es zu übersetzen.
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform vec4 line[${shapes.length}]; // Anfang und Ende
uniform vec4 form[${shapes.length}]; // Dicke am Anfang und Ende, Drehung der Fasern, 1 für hinten
uniform float heat[${shapes.length}];
vec3 color, glow;

float limb(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 d = b - a;
  float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
  return length(p - a - d * t) - mix(ra, rb, t);
}
float join(float a, float b, float k) {
  float q = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - q * q * k * 0.25;
}
float body(vec2 p) {
  float d = length((p - vec2(0.0, 7.42)) / vec2(0.40, 0.53)) * 0.45 - 0.45;
  d = join(d, limb(p, vec2(0.0, 7.0), vec2(0.0, 6.4), 0.22, 0.27), 0.15);
  d = join(d, limb(p, vec2(0.10, 6.42), vec2(0.92, 6.12), 0.17, 0.24), 0.2);
  float torso = join(limb(p, vec2(0.42, 5.75), vec2(0.27, 4.75), 0.58, 0.42), limb(p, vec2(0.27, 4.75), vec2(0.42, 3.95), 0.42, 0.49), 0.25);
  // Die Brust ist in der Mitte sonst eingedrückt.
  torso = join(torso, max(p.x - 0.3, max(p.y - 6.2, 3.7 - p.y)), 0.1);
  d = join(d, torso, 0.2);
  float arm = join(limb(p, vec2(1.08, 6.0), vec2(1.40, 4.85), 0.33, 0.215), limb(p, vec2(1.42, 4.75), vec2(1.72, 3.72), 0.225, 0.115), 0.16);
  d = join(d, join(arm, limb(p, vec2(1.76, 3.58), vec2(1.83, 3.2), 0.13, 0.08), 0.12), 0.10);
  float leg = join(limb(p, vec2(0.50, 3.72), vec2(0.49, 2.25), 0.47, 0.25), limb(p, vec2(0.52, 1.62), vec2(0.47, 0.55), 0.275, 0.12), 0.45);
  return join(d, join(leg, limb(p, vec2(0.47, 0.36), vec2(0.62, 0.10), 0.12, 0.10), 0.16), 0.12);
}
vec3 ember(float x) {
  return mix(mix(vec3(0.50, 0.06, 0.12), vec3(1.0, 0.30, 0.10), smoothstep(0.2, 0.75, x)), vec3(1.0, 0.74, 0.36), smoothstep(0.7, 1.35, x));
}
void muscle(vec2 p, vec2 a, vec2 b, float ra, float rb, float hot, float twist) {
  vec2 d = b - a, q = p - a;
  float full = length(d);
  vec2 u = d / full, v = vec2(-u.y, u.x);
  float t = clamp(dot(q, u) / full, 0.0, 1.0);
  float r = mix(ra, rb, t) * (0.3 + 0.7 * pow(sin(3.14159 * (0.05 + 0.9 * t)), 0.6));
  vec2 e = q - d * t;
  float edge = length(e) - r;
  if (edge > (hot > 0.0 ? 0.8 : 0.02)) return;
  glow += ember(hot) * hot * hot * exp(-max(edge, 0.0) * 7.0) * 0.30;
  float inside = smoothstep(0.012, -0.012, edge);
  if (inside <= 0.0) return;
  vec2 n = e / r;
  float z = sqrt(max(1.0 - dot(n, n), 0.0));
  vec3 normal = normalize(vec3(n * 0.95, z + 0.25));
  float across = dot(q, v) / r, along = dot(q, u) / full;
  float fiber = 0.5 + 0.5 * sin((across * (9.0 + twist * along) + along * twist) * 1.7 + 0.6 * sin(along * 9.0));
  float light = max(dot(normal, normalize(vec3(-0.45, 0.75, 0.65))), 0.0);
  float shine = pow(max(dot(normal, normalize(vec3(-0.3, 0.6, 0.9))), 0.0), 22.0);
  vec3 cold = vec3(0.20, 0.17, 0.27) * (0.35 + 0.85 * light) + shine * 0.10 + fiber * 0.012;
  vec3 warm = ember(hot * (0.55 + 0.75 * z) + 0.10 * fiber) * (0.42 + 0.80 * light) * (0.86 + 0.14 * fiber) + shine * 0.38 + ember(1.2) * z * z * z * hot * 0.22;
  vec3 c = mix(cold, warm, smoothstep(0.0, 0.35, hot)) * (0.55 + 0.45 * smoothstep(0.0, 0.35, z));
  color = mix(color, c, inside);
}
void main() {
  float unit = ${f(HEIGHT)} / size.y;
  vec2 g = vec2(gl_FragCoord.x - size.x * 0.5, gl_FragCoord.y) * unit;
  bool back = g.x > 0.0;
  float apart = min(size.x * unit * 0.25, ${f(APART)});
  vec2 p = vec2(g.x - (back ? apart : -apart), g.y - ${f(GROUND)});
  float mirror = sign(p.x);
  p.x = abs(p.x);
  float d = body(p);
  // So weit draußen kommt auch kein Schein mehr an.
  if (d > 0.7) {
    gl_FragColor = vec4(0.0);
    return;
  }
  vec2 slope = vec2(0.0);
  if (d < 0.02) for (int i = 0; i < 4; i++) {
    vec2 step = i == 0 ? vec2(0.02, 0.0) : i == 1 ? vec2(-0.02, 0.0) : i == 2 ? vec2(0.0, 0.02) : vec2(0.0, -0.02);
    slope += step * body(p + step) / 0.0008;
  }
  slope.x *= mirror;
  float inside = smoothstep(0.012, -0.012, d);
  color = mix(vec3(0.085, 0.075, 0.135), vec3(0.12, 0.10, 0.18), smoothstep(0.0, 8.0, p.y));
  color += vec3(0.62, 0.50, 0.68) * exp(d * 9.0) * (0.16 + 0.42 * max(dot(slope, normalize(vec2(-0.5, 0.8))), 0.0));
  glow = vec3(0.0);
  for (int i = 0; i < ${shapes.length}; i++) {
    if ((form[i].w > 0.5) == back) muscle(p, line[i].xy, line[i].zw, form[i].x, form[i].y, heat[i], form[i].z);
  }
  vec3 shown = color * inside + glow * mix(0.8, 0.35, inside);
  gl_FragColor = vec4(shown, max(inside, clamp(max(glow.r, max(glow.g, glow.b)), 0.0, 1.0)));
}`;

const Limbs = () => (
  <>
    <circle cx="0" cy="-7.42" r="0.45" />
    <path d="M0-7V-6.2M-.9-6.05H.9M0-5.8V-4" />
    <path strokeWidth="0.55" d="M1.08-6 1.4-4.8 1.8-3.3M-1.08-6-1.4-4.8-1.8-3.3" />
    <path strokeWidth="0.75" d="M.45-3.9.5-2.1.48-.4M-.45-3.9-.5-2.1-.48-.4" />
  </>
);

/** Dieselbe Figur flach und ohne Grafikkarte. */
export function FlatBody({ load }: { load: Load }) {
  return (
    <svg className={styles.flat} viewBox={`${-2 * APART} ${GROUND - HEIGHT} ${4 * APART} ${HEIGHT}`} aria-hidden="true">
      {(["front", "back"] as const).map((side) => (
        <g key={side} transform={`translate(${side === "back" ? APART : -APART} 0)`}>
          <Limbs />
          {[1, -1].map((mirror) => (
            <g key={mirror} transform={`scale(${mirror} -1)`}>
              {shapes.filter((shape) => shape.side === side).map(({ muscle, from, to, radius }, index) => {
                const hot = (muscle && load[muscle]) || 0;
                return <line key={index} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} strokeWidth={radius[0] + radius[1]} data-hot={hot ? "" : undefined} style={hot ? { opacity: 0.45 + 0.55 * hot } : undefined} />;
              })}
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/**
 * Der Körper von vorn und hinten. Ändert sich `load`, wandert die Glut dorthin, danach steht das Bild still und braucht keinen Strom.
 * Was glüht, steht auf der Seite auch als Text, und was `onPick` kann, können auch Knöpfe. Deshalb wird das Bild nicht vorgelesen.
 */
export function Body({ load, onPick }: { load: Load; onPick?: (muscle: Muscle) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef<number[]>([]);
  const wake = useRef(() => {});

  useEffect(() => {
    target.current = muscleKeys.map((muscle) => load[muscle] ?? 0);
    wake.current();
  }, [load]);

  useEffect(() => {
    const canvas = ref.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const shown = new Float32Array(muscleKeys.length);
    let paint: (() => void) | null = null;
    let resize = () => {};
    let frame = 0;
    let before = 0;

    const draw = (now: number) => {
      frame = 0;
      if (!paint) return;
      const seconds = before ? Math.min((now - before) / 1000, 0.05) : 0;
      before = now;
      let settled = true;
      target.current.forEach((goal, at) => {
        const left = goal - shown[at]!;
        if (calm.matches || Math.abs(left) < 0.004) shown[at] = goal;
        else {
          shown[at]! += left * (1 - Math.exp(-5 * seconds));
          settled = false;
        }
      });
      paint();
      canvas.dataset.drawn = "";
      if (settled) before = 0;
      else frame = requestAnimationFrame(draw);
    };
    wake.current = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      const ready = prepare(canvas, FRAGMENT);
      if (!ready) return;
      const { gl, at } = ready;
      const [size, heat] = [at("size"), at("heat")];
      gl.uniform4fv(at("line"), shapes.flatMap(({ from, to }) => [...from, ...to]));
      gl.uniform4fv(at("form"), shapes.flatMap(({ radius, twist, side }) => [...radius, twist, side === "back" ? 1 : 0]));
      resize = () => {
        const sharp = Math.min(devicePixelRatio, 2);
        canvas.width = Math.round(canvas.offsetWidth * sharp);
        canvas.height = Math.round(canvas.offsetHeight * sharp);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(size, canvas.width, canvas.height);
      };
      resize();
      paint = () => {
        gl.uniform1fv(heat, shapes.map(({ muscle }) => (muscle ? shown[muscleKeys.indexOf(muscle)]! : 0)));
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
    // Eine neue Größe leert die Fläche, deshalb gleich neu malen.
    const measure = new ResizeObserver(() => {
      if (!paint) return;
      resize();
      paint();
    });

    start();
    measure.observe(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    return () => {
      cancelAnimationFrame(frame);
      paint = null;
      wake.current = () => {};
      measure.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      // Browser erlauben nur wenige Zeichenflächen zugleich.
      setTimeout(() => canvas.isConnected || canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext());
    };
  }, []);

  const pick = (event: MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    const unit = HEIGHT / box.height;
    const x = (event.clientX - box.left - box.width / 2) * unit;
    const apart = Math.min((box.width * unit) / 4, APART);
    const muscle = muscleAt(x > 0 ? "back" : "front", x - Math.sign(x) * apart, (box.bottom - event.clientY) * unit - GROUND, 22 * unit);
    if (muscle) onPick!(muscle);
  };
  return (
    <div className={styles.body} data-pick={onPick ? "" : undefined} aria-hidden="true" onClick={onPick && pick}>
      <canvas ref={ref} />
      <FlatBody load={load} />
    </div>
  );
}
