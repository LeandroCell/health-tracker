"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { WhenReady } from "../tagebuch/bereit";
import { Actions, ButtonLink, Empty, Field, List, Loading, Notice, Row, Section, Skeleton } from "../ui/bausteine";
import { Sheet } from "../ui/blatt";
import { Button } from "../ui/knopf";
import { lookUp } from "./aktionen";
import { parseBarcode } from "./barcode";
import styles from "./ernaehrung.module.css";
import { Portion } from "./menge";
import type { Answer, Food } from "./naehrwerte";
import { handOver } from "./produkt";
import { Scanner } from "./scanner";
import { LogFood } from "./tag";

type State = { kind: "idle" } | { kind: "offline" } | Exclude<Answer, { kind: "unknown" }> | { kind: "unknown"; code: string };

const notices = {
  unknown: ["low", "Zu dieser Nummer kennt Open Food Facts kein Produkt, und du hast keines angelegt. Prüf die Nummer oder leg es selbst an."],
  busy: ["low", "Gerade kommen zu viele Abfragen an. Versuch es in einer Minute noch einmal."],
  broken: ["bad", "Open Food Facts antwortet gerade nicht. Versuch es später noch einmal."],
  offline: ["bad", "Keine Verbindung. Versuch es gleich noch einmal."],
} as const;

const format = (value: number, digits: number) => value.toLocaleString("de-DE", { maximumFractionDigits: digits });

function Amount({ text }: { text: string | null }) {
  return text ?? <span className={styles.missing}>keine Angabe</span>;
}

/** Name, Marke und Nährwerte. Fehlende Werte stehen als „keine Angabe“ da, nie als 0. */
function FoodFacts({ food, own }: { food: Food; own: boolean }) {
  const { nutrients: n } = food;
  // Eigene Werte stehen so da, wie sie eingetippt wurden. Die von Open Food Facts haben oft Stellen, die nichts aussagen.
  const grams = (value: number | null) => (value === null ? null : `${format(value, own || value < 1 ? 2 : 1)} g`);
  const rows: [string, string | null][] = [
    ["Energie", n.kcal === null ? null : `${format(n.kcal, own ? 1 : 0)} kcal`],
    ["Fett", grams(n.fat)],
    ["davon gesättigte Fettsäuren", grams(n.saturatedFat)],
    ["Kohlenhydrate", grams(n.carbohydrates)],
    ["davon Zucker", grams(n.sugars)],
    ["Ballaststoffe", grams(n.fiber)],
    ["Eiweiß", grams(n.protein)],
    ["Salz", grams(n.salt)],
  ];
  return (
    <>
      <div className={styles.product}>
        <h3>{food.name ?? "Produkt ohne Namen"}</h3>
        <p>{food.brand ?? "Marke: keine Angabe"}</p>
        <p>Nummer {food.code}, Angaben {food.basis}</p>
      </div>
      <List label={`Nährwerte ${food.basis}`}>
        {rows.map(([name, text]) => <Row key={name} name={name} value={<Amount text={text} />} />)}
      </List>
    </>
  );
}

const licenses = <span className={styles.footnote}><a href="/lizenzen.txt">Lizenzen des Barcode-Lesers</a></span>;

const footnote = (
  <span className={styles.footnote}>
    Daten von <a href="https://world.openfoodfacts.org">Open Food Facts</a>, Lizenz <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>.
    {" "}Freiwillige pflegen sie, Fehler sind möglich.
  </span>
);

/** Öffnet dasselbe Blatt für die Menge wie die Suche. */
function LogBrand({ food, tag, first }: { food: Food; tag?: string; first: string }) {
  const [done, setDone] = useState<string>();
  const name = food.name ?? "Produkt ohne Namen";
  return (
    <div className={styles.block}>
      <Actions>
        <Sheet label="Eintragen" look="primary" icon="plus" title={name}>
          <Portion pick={{ source: "brand", key: food.code, name, detail: "", unit: food.basis.startsWith("je 100 ml") ? "ml" : "g", nutrients: food.nutrients, amount: 100 }} tag={tag} first={first} onDone={setDone} />
        </Sheet>
      </Actions>
      {done && <Notice tone="good">{done}</Notice>}
    </div>
  );
}

/** Barcode scannen oder eintippen, dann Name, Marke und Nährwerte sehen. Was gefunden wird, lässt sich gleich eintragen. */
export function FoodLookup({ tag, first }: { tag?: string; first: string }) {
  const [number, setNumber] = useState("");
  const [error, setError] = useState<string>();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [pending, start] = useTransition();
  const latest = useRef(0);

  const search = (input: string) => {
    const parsed = parseBarcode(input);
    const id = ++latest.current;
    if ("error" in parsed) {
      // Ein altes Ergebnis passte nicht mehr zur Nummer im Feld.
      setState({ kind: "idle" });
      return setError(parsed.error);
    }
    setError(undefined);
    start(async () => {
      let next: State;
      try {
        const result = await lookUp(parsed.code);
        if (result.kind === "invalid") {
          setError(result.error);
          next = { kind: "idle" };
        } else next = result.kind === "unknown" ? { kind: "unknown", code: parsed.code } : result;
      } catch (problem) {
        unstable_rethrow(problem); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
        next = { kind: "offline" };
      }
      // Kam inzwischen eine neuere Suche, gilt deren Ergebnis.
      if (id === latest.current) setState(next);
    });
  };

  return (
    <>
      <div id="barcode" className={styles.anchor}><Section title="Barcode" footnote={licenses}>
        <WhenReady>
          <div className={styles.stack}>
            <Scanner onCode={(code) => {
              setNumber(code);
              search(code);
            }} />
            <form className={styles.form} noValidate onSubmit={(event) => {
              event.preventDefault();
              search(number);
            }}>
              <Field label="Nummer unter dem Barcode" hint="8 bis 14 Ziffern. Leerzeichen sind egal." error={error} value={number} inputMode="numeric"
                autoComplete="off" enterKeyHint="search" maxLength={40} onChange={(event) => setNumber(event.target.value)} />
              <Button type="submit" pending={pending}>Suchen</Button>
            </form>
          </div>
        </WhenReady>
      </Section></div>
      <Section title="Nährwerte" footnote={state.kind === "found" && state.source === "own" ? "Von dir angelegt." : footnote}>
        {pending
          ? <Loading><Skeleton height={460} /></Loading>
          : state.kind === "idle"
            ? <Empty icon="fork" title="Noch kein Produkt">Scanne einen Barcode oder tipp die Nummer ein. Dann stehen hier Name, Marke und Nährwerte.</Empty>
            : state.kind === "found"
              ? <><p role="status" className={styles.srOnly}>Gefunden: {state.food.name ?? "Produkt ohne Namen"}</p><FoodFacts food={state.food} own={state.source === "own"} />
                {state.source === "own"
                  ? <LogFood key={state.id} food={state.id} name={state.food.name ?? "Produkt ohne Namen"} unit={state.unit} tag={tag} first={first} />
                  : <LogBrand key={state.food.code} food={state.food} tag={tag} first={first} />}
              </>
              : state.kind === "failed"
                ? <Notice tone="bad">{state.error}</Notice>
                : state.kind === "unknown"
                  ? <>
                    <Notice tone="low">{notices.unknown[1]}</Notice>
                    {/* Vor dem Wechsel der Seite, nie über die Adresse. */}
                    <div onClickCapture={() => handOver(state.code)}>
                      <Actions><ButtonLink href="/eintragen/ernaehrung/produkt" icon="plus">Selbst anlegen</ButtonLink></Actions>
                    </div>
                  </>
                  : <Notice tone={notices[state.kind][0]}>{notices[state.kind][1]}</Notice>}
      </Section>
    </>
  );
}
