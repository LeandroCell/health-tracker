/** Zeichnet die große Scheibe und hält sie in Bewegung. Die Farben kommen aus dem CSS, damit sie nur an einer Stelle stehen. */
import { type Piece, RINGS, type Ring, placeOf } from "./ringe";

/** Kantenlänge der Zeichnung in Punkten. Die Ringe brauchen 350, der Rest ist Platz für Schein und Funken. */
const VIEW = 460;
/** In dieser Reihenfolge, damit Haken über allem liegen. */
export const states = ["ahead", "free", "done"] as const satisfies readonly Piece["state"][];

/** Farbe und Deckkraft einer Sorte Stücke in einem Ring. In einer geschafften Woche sind auch freie Tage zart gefärbt. */
export function inkOf(ring: Ring, state: Piece["state"]): { tinted: boolean; alpha: number } {
  if (state === "done") return { tinted: true, alpha: ring.pieces[0]!.light };
  if (state === "ahead") return { tinted: false, alpha: 0.05 };
  return ring.closed ? { tinted: true, alpha: 0.24 } : { tinted: false, alpha: 0.1 };
}

type Spark = { born: number; life: number; angle: number; turn: number; radius: number; way: number; size: number };

/** `spread` ist der Bogen, aus dem die Funken kommen: ein Stück oder der ganze Ring. */
function sparksFrom(ring: number, piece: number, whole: boolean, born: number): Spark[] {
  const { radius, from, to } = placeOf(ring, piece);
  const spread = whole ? 2 * Math.PI : to - from;
  return Array.from({ length: whole ? 90 : 26 }, () => ({
    born, radius, life: 600 + Math.random() * (whole ? 1100 : 600), angle: (from + to) / 2 + (Math.random() - 0.5) * spread,
    turn: (Math.random() - 0.5) * 0.5, way: 8 + Math.random() * (whole ? 40 : 28), size: 0.8 + Math.random() * 2.2,
  }));
}

export function createScene(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  let shown: { id: string; rings: Ring[] } | undefined;
  let colors = { hue: "", ink: "" };
  /** Wann die Ringe zu wachsen begannen und wann die letzte Welle losging. */
  let [born, wave] = [0, -Infinity];
  let sparks: Spark[] = [];
  let frame = 0;
  let visible = true;

  function paintRing(ring: Ring, index: number, now: number) {
    const moving = !calm.matches;
    const current = index === RINGS - 1;
    // Die Welle läuft in knapp einer Sekunde von außen nach innen und wird dabei schwächer.
    const passed = (now - wave) / 950;
    const glow = moving ? Math.max(0, 1 - Math.abs(passed - ((RINGS - 1 - index) / RINGS) * 0.8) * 5) * Math.max(0, 1 - passed / 2) : 0;
    const sway = moving ? Math.sin(now / 1700 + index * 0.42) * 0.9 : 0;
    const today = ring.pieces.findLastIndex(({ state }) => state !== "ahead");
    for (const state of states) {
      const { tinted, alpha } = inkOf(ring, state);
      let line = 0;
      context.beginPath();
      ring.pieces.forEach((piece, at) => {
        if (piece.state !== state) return;
        const { radius, width, from, to } = placeOf(index, at);
        const grown = moving && state === "done" ? 1 - (1 - Math.min(1, Math.max(0, (now - born - index * 55 - at * 22) / 420))) ** 3 : 1;
        if (grown === 0) return;
        const r = radius + sway + glow * 3;
        context.moveTo(Math.cos(from) * r, Math.sin(from) * r);
        context.arc(0, 0, r, from, from + (to - from) * grown);
        line = width + glow * 3;
      });
      if (!line) continue;
      context.strokeStyle = tinted ? colors.hue : colors.ink;
      context.globalAlpha = Math.min(1, alpha + (state === "done" ? glow * 0.6 : 0));
      context.lineWidth = line;
      const halo = state === "done" && (current || glow > 0.05 || (ring.closed && index > RINGS - 5)) ? (dark.matches ? 9 : 4) * (current ? 1 : 0.5) + glow * 13 : 0;
      // Der Schatten richtet sich nach Bildpunkten, nicht nach dem Maßstab der Zeichnung.
      context.shadowColor = colors.hue;
      context.shadowBlur = halo * (canvas.width / VIEW);
      context.stroke();
      context.shadowBlur = 0;
    }
    if (current && ring.pieces[today]?.state === "free") {
      const { radius, from, to } = placeOf(index, today);
      context.beginPath();
      context.arc(0, 0, radius + sway + 9, from - 0.02, to + 0.02);
      context.strokeStyle = colors.hue;
      context.globalAlpha = moving ? 0.65 + 0.3 * Math.sin(now / 420) : 0.8;
      context.lineWidth = 2;
      context.stroke();
    }
  }

  function paintSparks(now: number) {
    sparks = calm.matches ? [] : sparks.filter(({ born: start, life }) => now - start < life);
    context.shadowColor = colors.hue;
    context.shadowBlur = 5 * (canvas.width / VIEW);
    for (const { born: start, life, angle, turn, radius, way, size } of sparks) {
      const age = Math.max(0, (now - start) / life);
      const r = radius + way * (1 - (1 - age) ** 3);
      context.globalAlpha = (1 - age) ** 1.5;
      context.fillStyle = age < 0.25 && dark.matches ? "#ffffff" : colors.hue;
      context.beginPath();
      context.arc(Math.cos(angle + turn * age) * r, Math.sin(angle + turn * age) * r, size * (1 - age * 0.6), 0, 2 * Math.PI);
      context.fill();
    }
    context.shadowBlur = 0;
  }

  const draw = (now: number) => {
    frame = 0;
    if (!shown || !canvas.width) return;
    const scale = canvas.width / VIEW;
    context.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.width / 2);
    context.clearRect(-VIEW / 2, -VIEW / 2, VIEW, VIEW);
    context.lineCap = "round";
    shown.rings.forEach((ring, index) => paintRing(ring, index, now));
    paintSparks(now);
    context.globalAlpha = 1;
    if (visible && !calm.matches) wake();
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  const recolor = () => {
    const style = getComputedStyle(canvas);
    colors = { hue: style.color, ink: style.getPropertyValue("--label") };
    wake();
  };

  const sizes = new ResizeObserver(() => {
    // Schärfer sieht man bei den weichen Rändern nicht, es kostet nur Akku.
    canvas.width = canvas.height = Math.round(canvas.offsetWidth * Math.min(devicePixelRatio, 2));
    wake();
  });
  const watcher = new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting;
    if (visible) wake();
  });
  sizes.observe(canvas);
  watcher.observe(canvas);
  dark.addEventListener("change", recolor);
  calm.addEventListener("change", wake);

  return {
    /** Zeigt diese Ringe. Ein neuer Haken an derselben Gewohnheit löst Funken und die Welle aus. */
    show(id: string, rings: Ring[]) {
      const now = performance.now();
      const before = shown?.id === id ? shown.rings : undefined;
      if (!before) [born, sparks] = [now, []];
      else {
        rings.forEach((ring, index) => ring.pieces.forEach(({ day, state }, at) => {
          const old = before[index]!.pieces[at]!;
          if (state !== "done" || old.state === "done" || old.day !== day) return;
          wave = now;
          sparks.push(...sparksFrom(index, at, ring.closed && !before[index]!.closed, now));
        }));
      }
      shown = { id, rings };
      recolor();
    },
    stop() {
      cancelAnimationFrame(frame);
      shown = undefined;
      sizes.disconnect();
      watcher.disconnect();
      dark.removeEventListener("change", recolor);
      calm.removeEventListener("change", wake);
    },
  };
}
