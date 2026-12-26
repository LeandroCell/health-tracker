"use client";

import { startTransition, useId, useRef, useState } from "react";
import { WhenReady } from "../tagebuch/bereit";
import { Actions, List, Notice } from "../ui/bausteine";
import { Sheet } from "../ui/blatt";
import { Button } from "../ui/knopf";
import { Icon } from "../ui/symbole";
import { searchBrands } from "./aktionen";
import styles from "./ernaehrung.module.css";
import { type Choice, Portion } from "./menge";
import { macroShares } from "./protokoll";
import type { LogEntry } from "./protokoll-daten";
import { SmallSlice } from "./scheibe";
import { type BaseFood, type BaseRow, type BrandHit, type Index, brandQuery, prepare, searchBase } from "./suchen";

type Brands = { kind: "idle" } | { kind: "loading" } | { kind: "found"; hits: BrandHit[]; similar: boolean } | { kind: "busy" | "broken" | "offline" };

/** So lange nach dem letzten Buchstaben geht die Anfrage an die große Datenbank. */
const PAUSE = 400;
const NOTHING = { foods: [], similar: false };
const FIRST = { base: 5, brands: 12 };

const notices = {
  busy: ["low", "Gerade kommen zu viele Abfragen an. Versuch es in einer Minute noch einmal."],
  broken: ["low", "Die Markenprodukte antworten gerade nicht. Grundlebensmittel findest du trotzdem."],
  offline: ["low", "Keine Verbindung. Markenprodukte findest du wieder, sobald du Netz hast."],
} as const;

let index: Promise<Index> | undefined;
/** Einmal laden, danach sucht das Gerät allein. Nach einem Fehler versucht es der nächste Buchstabe wieder. */
const loadIndex = () => (index ??= fetch("/grundlebensmittel.json").then(async (answer) => {
  if (!answer.ok) throw new Error();
  return prepare((await answer.json()) as BaseRow[]);
}).catch((error) => {
  index = undefined;
  throw error;
}));

const format = (value: number) => value.toLocaleString("de-DE", { maximumFractionDigits: 0 });
const per = (kcal: number | null, unit = "g") => (kcal === null ? "kcal: keine Angabe" : `${format(kcal)} kcal je 100 ${unit}`);

const fromBase = ({ code, name, nutrients }: BaseFood): Choice => ({ source: "base", key: code, name, detail: per(nutrients.kcal), unit: "g", nutrients, amount: 100 });
const fromBrand = ({ code, name, brand, ...values }: BrandHit): Choice =>
  ({ source: "brand", key: code, name, detail: [brand, per(values.kcal)].filter(Boolean).join(", "), unit: "g", nutrients: values, amount: 100, rough: true });
const fromLog = ({ id, name, unit, amount, nutrients }: LogEntry): Choice => ({ source: "log", key: id, name, detail: per(nutrients.kcal, unit), unit, nutrients, amount });

function Hits({ label, picks, onDone, ...day }: { label: string; picks: Choice[]; onDone: (text: string) => void; tag?: string; first: string }) {
  return (
    <div className={styles.block}>
      <h3 className={styles.subhead}>{label}</h3>
      <List label={label}>
        {picks.map((pick) => (
          <li key={pick.source === "log" ? `${pick.unit} ${pick.name}` : pick.key}>
            <Sheet label={pick.name} title={pick.name} rowClass={styles.entry} row={(
              <>
                <SmallSlice shares={macroShares(pick.nutrients)} />
                <span className={styles.entryText}><span className={styles.entryName}>{pick.name}</span><span className={styles.entryDetail}>{pick.detail}</span></span>
                <span className={styles.add}><Icon name="add" /></span>
              </>
            )}>
              <Portion pick={pick} onDone={onDone} {...day} />
            </Sheet>
          </li>
        ))}
      </List>
    </div>
  );
}

/** Lebensmittel nach Namen suchen und eintragen. Grundlebensmittel findet das Gerät selbst, Marken unser Server bei Open Food Facts. */
export function FoodSearch({ recent, tag, first }: { recent: LogEntry[]; tag?: string; first: string }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [{ foods: base, similar }, setBase] = useState<{ foods: BaseFood[]; similar: boolean }>(NOTHING);
  const [brands, setBrands] = useState<Brands>({ kind: "idle" });
  const [all, setAll] = useState(false);
  const [done, setDone] = useState<string>();
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const search = (text: string) => {
    const turn = ++latest.current;
    setQuery(text);
    setAll(false);
    setDone(undefined);
    clearTimeout(timer.current);
    if (!text.trim()) setBase(NOTHING);
    else loadIndex().then((loaded) => turn === latest.current && setBase(searchBase(loaded, text)), () => {});
    if (!brandQuery(text)) return setBrands({ kind: "idle" });
    setBrands({ kind: "loading" });
    timer.current = setTimeout(() => startTransition(async () => {
      const result = await searchBrands(text).catch((): Brands => ({ kind: "offline" }));
      // Kam inzwischen ein anderes Suchwort, gilt dessen Ergebnis.
      if (turn === latest.current) startTransition(() => setBrands(result));
    }), PAUSE);
  };

  const day = { tag, first, onDone: setDone };
  const hits = brands.kind === "found" ? brands.hits : [];
  const empty = brands.kind === "found" && !hits.length && !base.length;
  // Erst wenn beide Quellen nichts Genaues haben, sagt es die Seite dazu.
  const guessed = brands.kind === "found" && (similar || brands.similar) && (similar || !base.length) && (brands.similar || !hits.length);
  const more = base.length > FIRST.base || hits.length > FIRST.brands;
  const cut = <T,>(items: T[], most: number) => (all ? items : items.slice(0, most));
  return (
    <section className={styles.finder} aria-labelledby={id}>
      <h2 id={id}>Was gab es?</h2>
      <WhenReady>
        <div className={styles.search}>
          <Icon name="search" />
          <input type="search" aria-label="Lebensmittel suchen" placeholder="Hähnchen, Skyr, Pizza …" value={query} maxLength={80} autoComplete="off" autoCorrect="off" spellCheck={false}
            enterKeyHint="search" onFocus={() => void loadIndex().catch(() => {})} onChange={(event) => search(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} />
          {query ? <button type="button" aria-label="Suche leeren" onClick={(event) => {
            search("");
            event.currentTarget.parentElement?.querySelector("input")?.focus();
          }}><Icon name="close" /></button> : <a href="#barcode" aria-label="Zum Barcode"><Icon name="barcode" /></a>}
        </div>
      </WhenReady>
      {done && <Notice tone="good">{done}</Notice>}
      {query.trim() ? (
        <>
          {guessed && <p className={styles.searching}>„{query.trim()}“ gibt es so nicht. Das hier ist ähnlich:</p>}
          {base.length > 0 && <Hits label="Grundlebensmittel" picks={cut(base, FIRST.base).map(fromBase)} {...day} />}
          {hits.length > 0 && <Hits label="Marken" picks={cut(hits, FIRST.brands).map(fromBrand)} {...day} />}
          {brands.kind === "loading" && <p className={styles.searching} aria-hidden="true">Marken werden gesucht …</p>}
          <p role="status" className={empty ? styles.hint : styles.srOnly}>
            {brands.kind === "loading" || brands.kind === "idle" ? "" : empty ? "Nichts gefunden. Scanne den Barcode oder leg das Produkt weiter unten selbst an." : `${base.length + hits.length} Treffer`}
          </p>
          {brands.kind in notices && <Notice tone={notices[brands.kind as keyof typeof notices][0]}>{notices[brands.kind as keyof typeof notices][1]}</Notice>}
          {more && !all && <Actions><Button onClick={() => setAll(true)}>Mehr anzeigen</Button></Actions>}
          <p className={styles.sources}>
            Grundlebensmittel: Max Rubner-Institut, <a href="https://blsdb.de">BLS 4.0</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>.
            {" "}Marken: <a href="https://world.openfoodfacts.org">Open Food Facts</a>, <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>, von Freiwilligen gepflegt, Fehler sind möglich.
          </p>
        </>
      ) : recent.length > 0 && <Hits label="Zuletzt gegessen" picks={recent.map(fromLog)} {...day} />}
    </section>
  );
}
