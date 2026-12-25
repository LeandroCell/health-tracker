"use client";

import Link from "next/link";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { prepare } from "../ui/grafik";
import styles from "./nordlicht.module.css";
import { type Light, type Ray, piecesOf } from "./strahlen";

/** Farbe und Leuchtkraft je Phase, dieselben Farben wie im Meer unter dem Mond. Wach und ohne Messung bleibt es dunkel. */
const shine: Record<string, [color: string, strength: number]> = { d: ["#f3d6ff", 1], c: ["#a596ff", 0.74], u: ["#8fa3c4", 0.7], r: ["#4f58e0", 0.82] };
const names = [["r", "REM"], ["c", "Kern"], ["d", "Tief"], ["u", "Schlaf"]] as const;
const ROWS = 256;
/** Was zum Zeichnen nötig ist, ohne Texte. */
export type Curtain = Pick<Light, "slots" | "height"> & { rays: Pick<Ray, "slot" | "from" | "code">[] };

const FRAGMENT = `precision highp float;
uniform sampler2D nights;
uniform vec2 size;
uniform float seconds, wind, open, chosen, reach, filled;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  // Im Wind bewegt sich der Vorhang. Steht er still, liegt jede Phase genau an ihrer Uhrzeit.
  float fold = noise(vec2(p.x * 4.0 + seconds * 0.22, seconds * 0.3)) - 0.5;
  float fine = noise(vec2(p.x * 24.0 - seconds * 0.5, seconds * 0.45)) - 0.5;
  vec2 q = p + vec2(fine * 0.003, fold * 0.06 + fine * 0.014) * wind;

  vec4 light = texture2D(nights, q);
  // Das Licht steigt von jeder Nacht nach oben auf, wie bei einem echten Nordlicht.
  vec3 veil = vec3(0);
  float total = 0.0;
  for (int i = 1; i <= 20; i++) {
    float k = float(i) / 20.0, weight = (1.0 - k) * (1.0 - k);
    vec2 above = vec2(q.x + (hash(gl_FragCoord.xy + k) - 0.5) * 0.02, q.y + k * 0.3);
    if (above.y < 1.0) veil += texture2D(nights, above).rgb * weight;
    total += weight;
  }
  veil /= total;
  float streaks = 1.0 + (noise(vec2(p.x * 90.0, p.y * 2.0 - seconds * 0.7)) - 0.5) * 0.5 * wind;
  // Auf den Strahlen selbst bleibt der Schein schwach, sonst wären die Phasen nicht zu unterscheiden.
  veil *= vec3(0.85, 0.62, 0.95) * mix(0.9, 0.1, light.a) * smoothstep(0.0, 0.14, p.y);
  vec3 color = (light.rgb * 0.94 + veil) * streaks;

  // Beim Öffnen fällt der Vorhang von links nach rechts herab.
  float edge = open * 2.4 - p.x * 0.9 - p.y * 0.5;
  color *= smoothstep(0.0, 0.5, edge) * (1.0 + 0.8 * (1.0 - smoothstep(0.3, 1.0, edge)));
  if (chosen >= 0.0) color *= mix(1.05, 0.32, smoothstep(reach, reach * 1.25, abs(p.x - chosen)));

  // Beim Import leuchtet nur, was schon geladen ist, mit einer hellen Kante davor.
  color *= mix(1.0, 0.16, smoothstep(filled - 0.01, filled + 0.01, p.x)) + 1.4 * exp(-abs(p.x - filled) * 60.0) * step(filled, 0.999);

  vec2 cell = gl_FragCoord.xy / (size.x / 46.0);
  float seed = hash(floor(cell));
  float star = step(0.94, seed) * (1.0 - smoothstep(0.03, 0.12, length(fract(cell) - 0.3 - 0.4 * hash(floor(cell) + 7.0))));
  color += vec3(0.8, 0.84, 1.0) * star * (0.4 + 0.3 * sin(seconds * 1.4 + seed * 900.0)) * (1.0 - smoothstep(0.0, 0.25, max(color.r, color.b)));
  gl_FragColor = vec4(color, clamp(max(color.r, max(color.g, color.b)), 0.0, 1.0));
}`;

/** Zeichnet die Nächte ohne Grafikkarte. Das Bild ist zugleich die Vorlage für das leuchtende. */
function sketch(canvas: HTMLCanvasElement, { rays, slots, height }: Curtain) {
  const wide = slots > 40 ? 1 : 12;
  canvas.width = slots * wide;
  canvas.height = ROWS;
  const context = canvas.getContext("2d")!;
  for (const { slot, from, code } of rays) {
    for (const piece of piecesOf(code)) {
      const look = shine[piece.letter];
      if (!look) continue;
      [context.fillStyle, context.globalAlpha] = look;
      const [top, bottom] = [from + piece.from, from + piece.to].map((minutes) => (minutes / height) * ROWS) as [number, number];
      context.fillRect(slot * wide + (wide > 1 ? 2 : 0), top, wide > 1 ? wide - 4 : 1, bottom - top);
    }
  }
}

/** Sekunden, die der Wind nach dem Öffnen oder Berühren weht. Danach steht das Bild still und braucht keinen Strom. */
const WIND = 9;

type SkyProps = { light: Curtain; chosen?: number | null; /** Der Teil von links, der leuchtet. */ share?: number };

/** Kommt man in die App zurück, lädt sie die Werte neu. Sind sie gleich geblieben, bleibt auch das Bild stehen. */
export function Sky(props: SkyProps) {
  const { slots, height, rays } = props.light;
  return <Painting key={`${slots} ${height} ${rays.map(({ slot, from, code }) => `${slot} ${from} ${code}`).join()}`} {...props} />;
}

function Painting({ light: given, chosen = null, share = 1 }: SkyProps) {
  const [light] = useState(given);
  const plain = useRef<HTMLCanvasElement>(null);
  const glow = useRef<HTMLCanvasElement>(null);
  const target = useRef({ chosen, share });
  const wake = useRef(() => {});

  useEffect(() => {
    target.current = { chosen, share };
    wake.current();
  }, [chosen, share]);

  useEffect(() => {
    const [template, canvas] = [plain.current!, glow.current!];
    sketch(template, light);
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    canvas.width = Math.round(canvas.offsetWidth * Math.min(devicePixelRatio, 2));
    canvas.height = Math.round(canvas.offsetHeight * Math.min(devicePixelRatio, 2));
    let paint: ((wind: number) => void) | null = null;
    let [frame, before, seconds, left, open, filled] = [0, 0, 0, 0, 0, target.current.share];

    const draw = (now: number) => {
      frame = 0;
      if (!paint) return;
      const passed = before ? Math.min((now - before) / 1000, 0.05) : 0;
      before = now;
      filled += (target.current.share - filled) * (1 - Math.exp(-3 * passed));
      if (calm.matches) [left, open, filled] = [0, 1, target.current.share];
      seconds += passed;
      left = Math.max(0, left - passed);
      open = Math.min(1, open + passed / 1.8);
      // Am Ende steht genau das Ziel da.
      if (!left) filled = target.current.share;
      paint(Math.min(1, left / 3));
      canvas.dataset.drawn = "";
      if (left > 0 || open < 1) frame = requestAnimationFrame(draw);
      else before = 0;
    };
    wake.current = () => {
      left = WIND;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      const ready = prepare(canvas, FRAGMENT);
      if (!ready) return;
      const { gl, at } = ready;
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, template);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
      gl.uniform2f(at("size"), canvas.width, canvas.height);
      // Im Jahr ist eine Nacht nur einen Punkt breit, die Auswahl zeigt deshalb auch die Nachbarn.
      gl.uniform1f(at("reach"), Math.max(0.5 / light.slots, 0.008));
      const [time, wind, opened, place, lit] = ["seconds", "wind", "open", "chosen", "filled"].map(at);
      paint = (strength) => {
        gl.uniform1f(time!, seconds);
        gl.uniform1f(wind!, strength);
        gl.uniform1f(opened!, open);
        gl.uniform1f(place!, target.current.chosen === null ? -1 : (light.rays[target.current.chosen]!.slot + 0.5) / light.slots);
        gl.uniform1f(lit!, filled);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      if (seen) wake.current();
    };
    // iOS nimmt Apps im Hintergrund die Grafikkarte weg und gibt sie später zurück.
    const lost = (event: Event) => {
      event.preventDefault();
      paint = null;
      delete canvas.dataset.drawn;
    };
    // Der Vorhang fällt erst, wenn man ihn sieht.
    let seen = false;
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry!.isIntersecting;
      if (seen) wake.current();
    }, { threshold: 0.2 });

    start();
    watch.observe(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      watch.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      // Browser erlauben nur wenige Zeichenflächen zugleich. Beim Blättern verlöre sonst irgendwann der Mond seine.
      setTimeout(() => canvas.isConnected || canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext());
    };
  }, [light]);

  return <div className={styles.lights} aria-hidden="true"><canvas ref={glow} /><canvas ref={plain} /></div>;
}

/** Alle Nächte eines Zeitraums als Nordlicht. Jede ist ein Strahl vom Einschlafen bis zum Aufwachen. */
export function Aurora({ light }: { light: Light }) {
  const { rays, slots } = light;
  const [pinned, setPinned] = useState<number | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  const start = useRef<{ pinned: number | null; at: number; moved: boolean }>(undefined);
  const index = pointed ?? pinned;
  const ray = index === null ? null : (rays[index] ?? null);
  const chosen = ray && index;

  const nearest = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const place = ((event.clientX - left) / width) * slots - 0.5;
    return rays.reduce((best, { slot }, index) => (Math.abs(slot - place) < Math.abs(rays[best]!.slot - place) ? index : best), 0);
  };
  // Wie im Meer unter dem Mond: tippen oder ziehen, noch einmal tippen hebt auf. Mit der Maus reicht Zeigen, ein Klick hält die Nacht fest.
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    start.current = { pinned, at: nearest(event), moved: false };
    setPointed(null);
    setPinned(nearest(event));
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.buttons) {
      if (start.current && nearest(event) !== start.current.at) start.current.moved = true;
      setPinned(nearest(event));
    } else if (event.pointerType === "mouse") setPointed(nearest(event));
  };
  const onPointerUp = () => {
    if (start.current && !start.current.moved && start.current.at === start.current.pinned) setPinned(null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") return setPinned(null);
    // Der Regler steht ohne Auswahl schon auf der neuesten Nacht. Die erste Taste wählt sie, sonst täte „nach rechts“ nichts.
    if (ray || !/^(Arrow|Page|Home|End)/.test(event.key)) return;
    event.preventDefault();
    setPinned(event.key === "Home" ? 0 : rays.length - 1);
  };
  const legend = names.filter(([letter]) => rays.some(({ code }) => code.includes(letter)));

  return (
    <section className={styles.sky} aria-label="Nächte im Überblick">
      <div className={styles.skyText}>
        <h3>{ray ? ray.title : light.title}</h3>
        <p>{ray ? ray.text : light.text}</p>
      </div>
      <div className={styles.plot}>
        <div className={styles.hours} aria-hidden="true">{light.hours.map(({ at, text }) => <span key={at} style={{ top: `${at}%` }}>{text}</span>)}</div>
        <div
          className={styles.curtain} data-testid="nordlicht" data-chosen={ray ? "" : undefined}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          onPointerCancel={() => setPinned(start.current?.pinned ?? null)} onPointerLeave={() => setPointed(null)}
        >
          {light.hours.map(({ at }) => <hr key={at} aria-hidden="true" style={{ top: `${at}%` }} />)}
          <Sky light={light} chosen={chosen} />
          {ray && <i style={{ left: `${((ray.slot + 0.5) / slots) * 100}%` }} />}
          <input
            type="range" min={0} max={rays.length - 1} step={1} value={chosen ?? rays.length - 1} aria-label="Nacht wählen"
            aria-valuetext={ray ? `${ray.title}: ${ray.text}` : `${light.title}. ${light.text}`}
            onChange={(event) => setPinned(Number(event.target.value))}
            onKeyDown={onKeyDown}
          />
        </div>
        <div className={styles.calendarLine} aria-hidden="true">{light.ticks.map(({ at, text, minor }) => <span key={at} data-minor={minor ? "" : undefined} style={{ left: `${at}%` }}>{text}</span>)}</div>
      </div>
      <div className={styles.skyFoot}>
        {ray
          ? <Link href={`?ansicht=tag&tag=${ray.day}`} scroll={false}>Diese Nacht ansehen</Link>
          : <ul>{legend.map(([letter, name]) => <li key={letter} data-phase={letter}>{name}</li>)}</ul>}
      </div>
    </section>
  );
}
