"use client";

import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import styles from "./diagramme.module.css";
import type { Point, Tick } from "./werte";

type Props = { title: string; shape: "bars" | "line"; points: Point[]; ticks: Tick[]; summary: { text: string; label: string } };

/** Zeichnet das Diagramm und zeigt den gewählten Punkt darüber an. */
export function Plot({ title, shape, points, ticks, summary }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const touched = useRef<number | null>(null);
  const beforeTouch = useRef<number | null>(null);
  const point = selected === null ? null : points[selected]!;

  const bottom = ticks[0]!.value;
  const top = ticks.at(-1)!.value;
  const across = (index: number) => ((index + 0.5) / points.length) * 100;
  const up = (value: number) => ((value - bottom) / (top - bottom)) * 100;
  const hasValue = (index: number) => typeof points[index]?.value === "number";

  const indexAt = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return Math.min(points.length - 1, Math.max(0, Math.floor(((event.clientX - left) / width) * points.length)));
  };
  // Mit dem Finger: Tippen wählt, noch einmal tippen hebt auf, waagrecht ziehen wandert mit. Mit der Maus reicht Zeigen.
  // Scrollt der Finger die Seite, bricht der Browser die Geste ab (pointercancel), und die vorige Auswahl gilt wieder.
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    touched.current = event.pointerType === "mouse" ? null : indexAt(event);
    beforeTouch.current = selected;
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const index = indexAt(event);
    if (event.pointerType !== "mouse") {
      // Ein Stift meldet sich schon, wenn er nur über dem Bildschirm schwebt.
      if (event.buttons === 0) return;
      if (touched.current === index) return;
      touched.current = null;
    }
    setSelected(index);
  };
  const onPointerUp = () => {
    const index = touched.current;
    touched.current = null;
    if (index !== null) setSelected(index === selected ? null : index);
  };

  const onPointerCancel = () => {
    touched.current = null;
    setSelected(beforeTouch.current);
  };

  // Solange nichts gewählt ist, beginnt jede Taste beim neuesten Wert, nur Pos1 beim ersten Platz.
  const lastValue = points.findLastIndex(({ value }) => value !== null);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") setSelected(null);
    else if (selected === null && /^(Arrow|Page|End|Home)/.test(event.key)) {
      event.preventDefault();
      setSelected(event.key === "Home" ? 0 : lastValue);
    }
  };

  return (
    <>
      <div className={styles.header} data-testid="anzeige">
        <div><h2>{title}</h2><p className={styles.value}>{point ? point.text : summary.text}</p></div>
        <div className={styles.context}><p>{point ? point.label : summary.label}</p>{points.some(({ detail }) => detail) && <p>{point?.detail}</p>}</div>
      </div>
      <div className={styles.chart}>
        <div className={styles.valueAxis} aria-hidden="true">{ticks.map(({ value, label }) => <span key={value}>{label}</span>)}</div>
        <div
          className={styles.plot} data-testid="flaeche" data-selected={selected !== null || undefined}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={(event) => event.pointerType === "mouse" && setSelected(null)}
        >
          {ticks.map(({ value }) => <span key={value} className={styles.grid} style={{ bottom: `${up(value)}%` }} />)}
          {selected !== null && <span className={styles.cursor} style={{ left: `${across(selected)}%` }} />}
          {points.map(({ key, low, high }, index) => low !== undefined && high !== undefined && (
            <span key={key} data-testid="spanne" className={styles.range} style={{ left: `${across(index)}%`, bottom: `${up(low)}%`, height: `${up(high) - up(low)}%`, width: `${50 / points.length}%` }} />
          ))}
          {shape === "bars" && points.map(({ key, value }, index) => value !== null && (
            <span key={key} data-testid="saeule" className={styles.bar} data-selected={index === selected || undefined} style={{ left: `${across(index)}%`, height: `${up(value)}%`, width: `${64 / points.length}%` }} />
          ))}
          {shape === "line" && (
            <>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {pieces(points).filter((piece) => piece.length > 1).map((piece) => (
                  <path key={piece[0]} d={piece.map((index, position) => `${position === 0 ? "M" : "L"}${across(index)} ${100 - up(points[index]!.value!)}`).join("")} />
                ))}
              </svg>
              {/* Bei vielen Punkten nur die, die keine Linie sichtbar macht, und den gewählten. */}
              {points.map(({ key, value }, index) => value !== null && (points.length <= 12 || index === selected || !(hasValue(index - 1) || hasValue(index + 1))) && (
                <span key={key} data-testid="punkt" className={styles.dot} style={{ left: `${across(index)}%`, bottom: `${up(value)}%` }} />
              ))}
            </>
          )}
          {/* Für Tastatur und Vorlesehilfen. Finger und Maus bedient die Fläche selbst. */}
          <input
            type="range" min={0} max={points.length - 1} step={1} value={selected ?? lastValue}
            aria-label={`${title}: Zeitpunkt wählen`}
            aria-valuetext={point ? `${point.label}: ${point.text}${point.detail ? `, ${point.detail}` : ""}` : `${summary.label}: ${summary.text}`}
            onChange={(event) => setSelected(selected === null ? lastValue : Number(event.target.value))}
            onKeyDown={onKeyDown}
          />
        </div>
        <div className={styles.timeAxis} data-testid="zeitachse" aria-hidden="true">
          {points.map(({ key, tick, minorTick }, index) => tick && <span key={key} data-minor={minorTick || undefined} style={{ left: `${across(index)}%` }}>{tick}</span>)}
        </div>
      </div>
    </>
  );
}

/** Zusammenhängende Strecken mit Werten. Über eine Lücke führt keine Linie. */
function pieces(points: Point[]): number[][] {
  const result: number[][] = [];
  points.forEach(({ value }, index) => {
    if (value === null) return;
    if (index > 0 && points[index - 1]!.value !== null) result.at(-1)!.push(index);
    else result.push([index]);
  });
  return result;
}
