"use client";

import { useEffect, useRef } from "react";
import styles from "./gewohnheiten.module.css";
import { type Ring, placeOf } from "./ringe";
import { createScene, inkOf, states } from "./zeichnen";

/** Die große Scheibe. `label` sagt, was sie zeigt, die Einzelheiten stehen daneben als Text. */
export function Rings({ id, rings, label }: { id: string; rings: Ring[]; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene>>(null);
  useEffect(() => {
    const context = canvas.current!.getContext("2d");
    if (!context) return;
    const created = createScene(canvas.current!, context);
    scene.current = created;
    return created.stop;
  }, []);
  useEffect(() => scene.current?.show(id, rings));
  return <canvas ref={canvas} className={styles.rings} role="img" aria-label={label} />;
}

const point = (radius: number, angle: number) => `${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)}`;

/** Dieselbe Scheibe in klein und ohne Bewegung. Sie ist nur Schmuck neben dem Namen. */
export const Disc = ({ rings }: { rings: Ring[] }) => (
  <svg className={styles.disc} viewBox="-176 -176 352 352" fill="none" strokeLinecap="round" aria-hidden="true">
    {rings.flatMap((ring, index) => states.map((state) => {
      const { tinted, alpha } = inkOf(ring, state);
      const pieces = ring.pieces.flatMap((piece, at) => (piece.state === state ? [placeOf(index, at)] : []));
      if (pieces.length === 0) return null;
      const line = pieces.map(({ radius, from, to }) => `M${point(radius, from)}A${radius} ${radius} 0 0 1 ${point(radius, to)}`).join("");
      return <path key={`${index}${state}`} d={line} stroke={tinted ? "var(--c)" : "var(--label)"} strokeOpacity={alpha.toFixed(2)} strokeWidth={pieces[0]!.width + 1.4} />;
    }))}
  </svg>
);
