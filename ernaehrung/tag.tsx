"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { send, useToday } from "../gewohnheiten/haken";
import { shiftDay } from "../heute/rechnen";
import { WhenReady } from "../tagebuch/bereit";
import { localTime } from "../tagebuch/zeit";
import { Actions, ButtonLink, Field, List, Notice } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { Icon } from "../ui/symbole";
import styles from "./ernaehrung.module.css";
import { type DayTotal, type Goals, compare, macroShares, onDay, parseAmount, portion, sumDay } from "./protokoll";
import { changeAmount, deleteLog, logFood, logWater } from "./protokoll-aktionen";
import type { LogEntry } from "./protokoll-daten";
import { deleteRecipeLog } from "./rezept-aktionen";
import { type RecipeGroup, byRecipe, countText, kcalText, recipeShares, totalsOf } from "./rezept";
import { Slice, SmallSlice } from "./scheibe";
import { DAY_PARTS, type DayPart, dayPart } from "./suchen";
import { NumberLine } from "./zeile";

export const PAGE = "/eintragen/ernaehrung";
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const format = (value: number, digits = 0) => value.toLocaleString("de-DE", { maximumFractionDigits: digits });
const typed = (value: number) => String(value).replace(".", ",");

/** Der gezeigte Tag: aus der Adresse, sonst heute. Was heute ist, sagt das Gerät, künftige Tage gibt es nicht. */
export function useDay(tag: string | undefined, first: string) {
  const today = useToday(first);
  return { today, day: tag && tag < today ? tag : today };
}

export function dayName(day: string, today: string) {
  if (day === today) return "Heute";
  if (day === shiftDay(today, -1)) return "Gestern";
  const year = day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", year, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

const without = (count: number) => `${count} ${count === 1 ? "Eintrag" : "Einträge"} ohne Angabe`;

/** Summe zum Ziel. Fehlen bei Einträgen Angaben, ist die Summe nur eine Untergrenze. Über dem Ziel bleibt der Balken voll, die Zahl stimmt. */
function Total({ name, unit, total, goal, look }: { name: string; unit: string; total: DayTotal; goal: number | null; look: "energy" | "protein" | "fat" | "carbs" | "water" }) {
  // Ohne Einträge ist die Summe 0. Fehlt die Angabe bei allen, ist sie unbekannt.
  const value = total.value ?? (total.missing ? null : 0);
  // Wasser so genau, wie es eingetippt wird. Gramm unter 10 mit einer Stelle, sonst ganz.
  const number = value === null ? null : format(value, unit === "ml" || (unit === "g" && value < 10) ? 1 : 0);
  const rest = goal === null ? ` ${unit}` : ` von ${format(goal)} ${unit}`;
  const least = total.missing > 0 && number !== null;
  const share = compare(value, goal)?.share;
  return (
    <div className={styles.total} data-look={look} role="group" aria-label={name}>
      <span className={styles.totalName}>{name}</span>
      <span className={styles.totalValue}>
        {number === null ? "keine Angabe" : <>{least && <small>mindestens </small>}<strong>{number}</strong><small>{rest}</small></>}
      </span>
      {share !== undefined && (
        <div className={styles.bar} role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={goal!} aria-valuenow={Math.min(value!, goal!)}
          aria-valuetext={`${least ? "mindestens " : ""}${number}${rest}`}>
          <span style={{ transform: `scaleX(${Math.min(share, 1)})` }} />
        </div>
      )}
      {total.missing > 0 && <span className={styles.totalNote}>{without(total.missing)}</span>}
    </div>
  );
}

/** So viele ml füllen das Glas im Bild, wenn es kein Ziel gibt. Nur ein Maßstab, keine Empfehlung. */
const GLASS = 3000;

/** Der Tag mit Summen, Wasser und Einträgen. `first` ist heute in Berlin, bis der Browser übernimmt. */
export function DayView({ entries, goals, tag, first }: { entries: LogEntry[]; goals: Goals; tag?: string; first: string }) {
  const id = useId();
  const { today, day } = useDay(tag, first);
  const shown = onDay(entries, day);
  const totals = sumDay(shown.filter(({ water }) => !water).map(({ nutrients, amount }) => portion(nutrients, amount)));
  // In Zehnteln, so wie die Tabelle die Menge speichert. Das addiert sich ohne Rundungsfehler.
  const water = shown.filter(({ water }) => water).reduce((sum, { amount }) => sum + Math.round(amount * 10), 0) / 10;
  const next = shiftDay(day, 1);
  const later = day < today;
  // Ohne Ziel sähe ein volles Bild sonst aus wie ein erreichtes.
  const scale = [goals.kcal === null && "Ohne Energieziel ist die Schale immer ganz.", goals.water === null && `Ohne Wasserziel fasst das Glas ${format(GLASS)} ml.`].filter(Boolean).join(" ");
  const grams = (key: "protein" | "fat" | "carbohydrates") => totals[key].value;
  return (
    <section className={styles.day} aria-labelledby={id}>
      <header className={styles.dayHead}>
        <Link href={`${PAGE}?tag=${shiftDay(day, -1)}`} aria-label="Voriger Tag"><Icon name="back" /></Link>
        <h2 id={id}>{dayName(day, today)}</h2>
        {/* Am letzten Tag bleibt der Link stehen und führt zum selben Tag. Verschwände er, ginge der Tastatur die Stelle verloren. */}
        <Link href={later && next !== today ? `${PAGE}?tag=${next}` : PAGE} aria-label="Nächster Tag" aria-disabled={later ? undefined : true}><Icon name="next" /></Link>
      </header>
      <div className={styles.glass}>
        <Slice shares={macroShares({ protein: grams("protein"), fat: grams("fat"), carbohydrates: grams("carbohydrates") })}
          // Ohne Ziel gibt es kein Teilstück, dann ist die Schale ganz.
          energy={compare(totals.kcal.value ?? 0, goals.kcal)?.share ?? (totals.kcal.value ? 1 : 0)}
          level={Math.min(water / (goals.water ?? GLASS), 1)} />
        <Total look="energy" name="Energie" unit="kcal" total={totals.kcal} goal={goals.kcal} />
        <div className={styles.totals}>
          <Total look="protein" name="Eiweiß" unit="g" total={totals.protein} goal={goals.protein} />
          <Total look="fat" name="Fett" unit="g" total={totals.fat} goal={goals.fat} />
          <Total look="carbs" name="Kohlenhydrate" unit="g" total={totals.carbohydrates} goal={goals.carbohydrates} />
        </div>
      </div>
      {/* key: Meldungen vom vorigen Tag bleiben nicht stehen. */}
      <Water key={`w${day}`} day={day} drunk={water} goal={goals.water} />
      <Entries key={`e${day}`} entries={shown} />
      <Actions><ButtonLink href={`${PAGE}/ziele`}>Ziele festlegen</ButtonLink></Actions>
      {scale && <p className={styles.scale}>{scale}</p>}
    </section>
  );
}

/**
 * Kennung für einen Eintrag. Nach einem Fehler behält dieselbe Eingabe ihre Kennung: Kam der erste Versuch doch an, bleibt es ein Eintrag.
 * Eine andere Eingabe ist immer ein neuer Eintrag. Mit der alten Kennung ginge sie still verloren.
 */
export function useAttempt() {
  const last = useRef<{ input: string; id: string }>(undefined);
  return {
    idFor(input: string) {
      if (last.current?.input !== input) last.current = { input, id: crypto.randomUUID() };
      return last.current.id;
    },
    finish: () => void (last.current = undefined),
  };
}

function Water({ day, drunk, goal }: { day: string; drunk: number; goal: number | null }) {
  const attempt = useAttempt();
  const [amount, setAmount] = useState("");
  const [which, setWhich] = useState<string>();
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const add = (ml: string, own: boolean) => {
    // Erst leeren: Ein Screenreader liest dieselbe Meldung sonst kein zweites Mal vor.
    setDone(undefined);
    setFailed(undefined);
    const checked = parseAmount(ml);
    setError("error" in checked ? checked.error : undefined);
    if ("error" in checked) return;
    const id = attempt.idFor(`${checked.amount} ${day}`);
    setWhich(own ? "own" : ml);
    start(async () => {
      const problem = await send(() => logWater(id, ml, zone(), day));
      if (problem) return setFailed(problem);
      setDone(`${format(checked.amount, 1)} ml Wasser eingetragen.`);
      attempt.finish();
      if (own) setAmount("");
    });
  };
  return (
    <div className={styles.card}>
      <Total look="water" name="Wasser" unit="ml" total={{ value: drunk, missing: 0 }} goal={goal} />
      {/* Bis die Antwort da ist, sind alle Knöpfe gesperrt: Ein zweiter Eintrag bekäme sonst dieselbe Kennung. */}
      <WhenReady>
        <div className={styles.buttons}>
          {["250", "500"].map((ml) => <Button key={ml} icon="drop" pending={pending && which === ml} aria-disabled={pending} onClick={() => !pending && add(ml, false)}>{ml} ml</Button>)}
        </div>
        <form noValidate onSubmit={(event) => {
          event.preventDefault();
          if (!pending) add(amount, true);
        }}>
          <NumberLine label="Eigene Menge in ml" value={amount} error={error} inputMode="decimal" onChange={(event) => setAmount(event.target.value)}>
            <Button type="submit" pending={pending && which === "own"} aria-disabled={pending}>Eintragen</Button>
          </NumberLine>
        </form>
      </WhenReady>
      {failed && <Notice tone="bad">{failed}</Notice>}
      {done && <Notice tone="good">{done}</Notice>}
    </div>
  );
}

function Entries({ entries }: { entries: LogEntry[] }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState<string>();
  const [gone, setGone] = useState<string>();
  const deleted = (name: string) => {
    setGone(`„${name}“ gelöscht.`);
    // Der Eintrag verschwindet, der Fokus bleibt in der Nähe.
    heading.current?.focus();
  };
  return (
    <div className={styles.block}>
      <h3 ref={heading} tabIndex={-1} className={styles.subhead}>Einträge</h3>
      {gone && <Notice tone="good">{gone}</Notice>}
      {entries.length === 0
        ? <p className={styles.hint}>Noch nichts eingetragen.</p>
        : (
          <div className={styles.parts} role="group" aria-label="Einträge">
            {(Object.keys(DAY_PARTS) as DayPart[]).map((part) => {
              const shown = entries.filter(({ occurredAt, timeZone }) => dayPart(localTime(new Date(occurredAt), timeZone)) === part);
              if (!shown.length) return null;
              const { kcal } = sumDay(shown.filter(({ water }) => !water).map(({ nutrients, amount }) => portion(nutrients, amount)));
              return (
                <div key={part}>
                  <h4 className={styles.part}>{DAY_PARTS[part].name}{kcal.value !== null && <span>{kcal.missing > 0 && "mindestens "}{format(kcal.value)} kcal</span>}</h4>
                  <List label={DAY_PARTS[part].name}>
                    {byRecipe(shown).map((item) => "entries" in item
                      ? <RecipeEntry key={item.recipeLog} group={item} open={open === item.recipeLog} onToggle={(now) => setOpen(now ? item.recipeLog : undefined)} onDeleted={deleted} />
                      : <EntryRow key={item.id} entry={item} open={open === item.id} onToggle={(now) => setOpen(now ? item.id : undefined)} onDeleted={() => deleted(item.name)} />)}
                  </List>
                </div>
              );
            })}
          </div>
        )}
    </div>
  );
}

function EntryRow({ entry, open, onToggle, onDeleted }: { entry: LogEntry; open: boolean; onToggle: (open: boolean) => void; onDeleted: () => void }) {
  const { id, name, amount, unit, water, nutrients } = entry;
  const kcal = water ? undefined : portion(nutrients, amount).kcal;
  const detail = `${format(amount, 1)} ${unit}${kcal === undefined ? "" : kcal === null ? ", kcal: keine Angabe" : `, ${format(kcal)} kcal`}`;
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const toggle = useRef<HTMLButtonElement>(null);

  const save = () => {
    const checked = parseAmount(draft);
    if ("error" in checked) return setError(checked.error);
    start(async () => {
      const problem = await send(() => changeAmount(id, draft));
      setError(problem);
      if (problem) return;
      onToggle(false);
      toggle.current?.focus();
    });
  };
  const remove = () => {
    if (!window.confirm(`„${name}“ löschen? Das lässt sich nicht rückgängig machen.`)) return;
    start(async () => {
      const problem = await send(() => deleteLog(id));
      if (problem) setError(problem);
      else onDeleted();
    });
  };

  return (
    <li>
      <button ref={toggle} type="button" className={styles.entry} aria-expanded={open} onClick={() => {
        setDraft(typed(amount));
        setError(undefined);
        onToggle(!open);
      }}>
        {water ? <span className={styles.drop}><Icon name="drop" /></span> : <SmallSlice shares={macroShares(nutrients)} />}
        <span className={styles.entryText}><span className={styles.entryName}>{name}</span><span className={styles.entryDetail}>{detail}</span></span>
        <Icon name="next" className={styles.chevron} />
      </button>
      {open && (
        <form className={styles.entryForm} noValidate onSubmit={(event) => {
          event.preventDefault();
          if (!pending) save();
        }}>
          <Field label={`Menge in ${unit}`} value={draft} error={error} inputMode="decimal" autoComplete="off" onChange={(event) => setDraft(event.target.value)} />
          <div className={styles.buttons}>
            <Button type="submit" pending={pending}>Speichern</Button>
            <Button look="danger" onClick={() => !pending && remove()}>Löschen</Button>
          </div>
        </form>
      )}
    </li>
  );
}

/** Ein eingetragenes Rezept als eine Zeile. Aufgeklappt stehen die Zutaten darin wie einzelne Einträge. */
function RecipeEntry({ group, open, onToggle, onDeleted }: { group: RecipeGroup<LogEntry>; open: boolean; onToggle: (open: boolean) => void; onDeleted: (name: string) => void }) {
  const { recipeLog, name, entries } = group;
  const [inner, setInner] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const remove = () => {
    if (!window.confirm(`„${name}“ löschen? Das lässt sich nicht rückgängig machen.`)) return;
    setProblem(undefined);
    start(async () => {
      const failed = await send(() => deleteRecipeLog(recipeLog));
      if (failed) setProblem(failed);
      else onDeleted(name);
    });
  };
  return (
    <li>
      <button type="button" className={styles.entry} aria-expanded={open} onClick={() => {
        setProblem(undefined);
        onToggle(!open);
      }}>
        <SmallSlice shares={recipeShares(entries)} />
        <span className={styles.entryText}>
          <span className={styles.entryName}>{name}</span>
          <span className={styles.entryDetail}>{countText(entries.length)}, {kcalText(totalsOf(entries).kcal)}</span>
        </span>
        <Icon name="next" className={styles.chevron} />
      </button>
      {open && (
        <div className={styles.entryForm}>
          <ul role="list" className={styles.ingredients} aria-label={`Zutaten von ${name}`}>
            {entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} open={inner === entry.id} onToggle={(now) => setInner(now ? entry.id : undefined)} onDeleted={() => onDeleted(entry.name)} />
            ))}
          </ul>
          {problem && <Notice tone="bad">{problem}</Notice>}
          <div className={styles.buttons}>
            <Button look="danger" pending={pending} onClick={remove}>Alles löschen</Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Menge zu einem eigenen Produkt. */
export function LogFood({ food, name, unit, tag, first }: { food: string; name: string; unit: "g" | "ml"; tag?: string; first: string }) {
  const { today, day } = useDay(tag, first);
  const attempt = useAttempt();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const label = dayName(day, today);

  const submit = () => {
    setDone(undefined);
    const checked = parseAmount(amount);
    setError("error" in checked ? checked.error : undefined);
    if ("error" in checked) return;
    const id = attempt.idFor(`${checked.amount} ${day}`);
    start(async () => {
      const problem = await send(() => logFood(id, food, amount, zone(), day));
      if (problem) return setError(problem);
      setDone(`${format(checked.amount, 1)} ${unit} „${name}“ eingetragen.`);
      attempt.finish();
      setAmount("");
    });
  };
  return (
    <div className={styles.block}>
      <WhenReady>
        <form className={styles.form} noValidate onSubmit={(event) => {
          event.preventDefault();
          if (!pending) submit();
        }}>
          <Field label={`Menge in ${unit}`} hint={day === today ? undefined : `Für ${label === "Gestern" ? "gestern" : label}.`} value={amount} error={error}
            inputMode="decimal" autoComplete="off" onChange={(event) => setAmount(event.target.value)} />
          <Button type="submit" pending={pending}>Eintragen</Button>
        </form>
      </WhenReady>
      {done && <Notice tone="good">{done}</Notice>}
    </div>
  );
}
