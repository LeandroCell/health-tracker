"use client";

import { unstable_rethrow } from "next/navigation";
import { type CSSProperties, useEffect, useId, useRef, useState, useTransition } from "react";
import { send } from "../gewohnheiten/haken";
import { localTime } from "../tagebuch/zeit";
import { Choices } from "../ui/auswahl";
import { Notice } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { lookUp } from "./aktionen";
import styles from "./ernaehrung.module.css";
import type { Nutrients } from "./naehrwerte";
import { macroShares, parseAmount } from "./protokoll";
import { logFound } from "./protokoll-aktionen";
import { SmallSlice } from "./scheibe";
import { DAY_PARTS, type DayPart, dayPart } from "./suchen";
import { useAttempt, useDay } from "./tag";
import { NumberLine } from "./zeile";

type Shown = Pick<Nutrients, "kcal" | "protein" | "fat" | "carbohydrates">;
/** Ein Treffer. `key` ist je nach Quelle der BLS-Code, der Barcode oder die Kennung des früheren Eintrags. Bei `rough` lädt das Blatt die genauen Werte nach. */
export type Choice = { source: "base" | "brand" | "log"; key: string; name: string; detail: string; unit: "g" | "ml"; nutrients: Shown; amount: number; rough?: boolean };

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const format = (value: number, digits = 0) => value.toLocaleString("de-DE", { maximumFractionDigits: digits });
const parts = (Object.keys(DAY_PARTS) as DayPart[]).map((value) => ({ value, label: DAY_PARTS[value].name }));

/** Menge und Tageszeit wählen. Die Scheibe wächst mit den Kalorien. */
export function Portion({ pick, tag, first, onDone }: { pick: Choice; tag?: string; first: string; onDone: (text: string) => void }) {
  const id = useId();
  const { day } = useDay(tag, first);
  const attempt = useAttempt();
  const form = useRef<HTMLFormElement>(null);
  const [exact, setExact] = useState<{ nutrients: Shown; unit: "g" | "ml" }>();
  const [amount, setAmount] = useState(String(pick.amount).replace(".", ","));
  const [part, setPart] = useState<DayPart>(() => dayPart(localTime(new Date(), zone())));
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const [pending, start] = useTransition();

  // Die Trefferliste kennt nur grobe Werte. Eingetragen werden die des Produkts, also stehen sie auch hier.
  useEffect(() => {
    if (!pick.rough) return;
    let gone = false;
    lookUp(pick.key).then((answer) => {
      if (!gone && answer.kind === "found") setExact({ nutrients: answer.food.nutrients, unit: answer.source === "own" ? answer.unit : answer.food.basis.startsWith("je 100 ml") ? "ml" : "g" });
    }, unstable_rethrow);
    return () => void (gone = true);
  }, [pick.rough, pick.key]);

  const { nutrients, unit } = exact ?? pick;
  const checked = parseAmount(amount);
  const grams = "error" in checked ? 0 : checked.amount;
  const share = (value: number | null) => (value === null ? null : (value * grams) / 100);
  const kcal = share(nutrients.kcal);
  // Fläche statt Durchmesser, sonst sähe doppelt so viel viermal so groß aus. 800 kcal füllen das Bild.
  const size = 0.4 + 0.6 * Math.sqrt(Math.min((kcal ?? 0) / 800, 1));

  const submit = () => {
    setFailed(undefined);
    setError("error" in checked ? checked.error : undefined);
    if ("error" in checked) return;
    const entry = attempt.idFor(`${checked.amount} ${day} ${part}`);
    start(async () => {
      const problem = await send(() => logFound(entry, pick.source, pick.key, amount, zone(), day, part));
      if (problem) return setFailed(problem);
      attempt.finish();
      onDone(`${format(checked.amount, 1)} ${unit} „${pick.name}“ eingetragen.`);
      form.current?.closest("dialog")?.close();
    });
  };

  return (
    <form ref={form} className={styles.portion} noValidate onSubmit={(event) => {
      event.preventDefault();
      if (!pending) submit();
    }}>
      <div className={styles.glass}>
        <div className={styles.lead}>
          <div className={styles.grow} style={{ "--size": size } as CSSProperties}><SmallSlice shares={macroShares(nutrients)} /></div>
          <div className={styles.total} data-look="energy" role="group" aria-label="Energie">
            <span className={styles.totalValue}>{kcal === null ? "kcal: keine Angabe" : <><strong>{format(kcal)}</strong><small> kcal</small></>}</span>
          </div>
        </div>
        <div className={styles.totals}>
          {([["protein", "Eiweiß", nutrients.protein], ["fat", "Fett", nutrients.fat], ["carbs", "Kohlenhydrate", nutrients.carbohydrates]] as const).map(([look, name, value]) => (
            <div key={look} className={styles.total} data-look={look} role="group" aria-label={name}>
              <span className={styles.totalName}>{name}</span>
              <span className={styles.totalValue}>{value === null ? "keine Angabe" : <><strong>{format(share(value)!, 1)}</strong><small> g</small></>}</span>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.card}>
        <NumberLine label={`Menge in ${unit}`} value={amount} error={error} inputMode="decimal" onChange={(event) => setAmount(event.target.value)} />
        <input id={`${id}r`} className={styles.slider} type="range" aria-label="Menge mit dem Regler" aria-valuetext={`${format(grams, 1)} ${unit}`} min={0} max={Math.max(500, pick.amount)} step={5} value={grams}
          onChange={(event) => setAmount(event.target.value === "0" ? "5" : event.target.value)} />
      </div>
      <Choices legend="Wann?" name={`${id}w`} options={parts} chosen={part} onChoose={setPart} />
      {failed && <Notice tone="bad">{failed}</Notice>}
      <div className={styles.confirm}><Button look="primary" type="submit" pending={pending}>Eintragen</Button></div>
    </form>
  );
}
