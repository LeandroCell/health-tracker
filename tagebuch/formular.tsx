"use client";

import { unstable_rethrow } from "next/navigation";
import { type ReactNode, startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Notice } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { Icon } from "../ui/symbole";
import { changeEntry, createEntry, deleteEntry } from "./aktionen";
import { WhenReady } from "./bereit";
import { type Draft, type Entry, type Field, scales, stepped } from "./eintrag";
import { Mark } from "./marke";
import { Paper } from "./papier";
import styles from "./seite.module.css";
import { type Drop, layers } from "./tropfen";
import { kinds } from "./uebung";
import { localTime } from "./zeit";

const OFFLINE = "Keine Verbindung. Deine Eingaben stehen noch hier, versuch es gleich noch einmal. Hilft das nicht, lade die Seite neu.";

/** Richtwerte der EU-Behörde für Lebensmittelsicherheit (EFSA, 2015) für übliche Portionen. Marken nach Packungsangabe, siehe docs/decisions.md. */
const drinks = [
  ["Kaffee", 90], ["Espresso", 80], ["Schwarztee", 50], ["Cola", 40], ["Energydrink", 80],
  ["LevlUp 8 g", 200], ["Monster 0,5 l", 160], ["Red Bull 0,25 l", 80],
  ["Kong Strong 0,33 l", 106], ["Kong Strong 0,5 l", 160], ["Effect 0,33 l", 106],
] as const;

type State = { error?: string; saved?: Drop };
type Form = Omit<Draft, "before" | "timeZone">;

/** Die Kennung entsteht hier und bleibt bis zum Erfolg gleich. So legt ein zweiter Versuch nichts doppelt an. */
const empty = (): Form => ({ id: crypto.randomUUID(), local: null, mood: null, energy: null, stress: null, caffeine: "", alcohol: "", breathing: "", meditation: "", note: "", custom: {} });

const typed = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

function filled(entry: Entry): Form {
  return {
    id: entry.id,
    local: localTime(new Date(entry.occurred_at), entry.time_zone),
    mood: entry.mood,
    energy: entry.energy,
    stress: entry.stress,
    caffeine: typed(entry.caffeine_mg),
    alcohol: typed(entry.alcohol_drinks),
    breathing: typed(entry.breathing_minutes),
    meditation: typed(entry.meditation_minutes),
    note: entry.note ?? "",
    custom: Object.fromEntries(Object.entries(entry.custom).map(([id, value]) => [id, typeof value === "number" ? typed(value) : value])),
  };
}

const dropOf = ({ id, mood, energy, stress }: Form): Drop => ({ id, mood, energy, stress });

const isBlank = ({ mood, energy, stress, caffeine, alcohol, note, custom }: Form) =>
  mood === null && energy === null && stress === null && !caffeine.trim() && !alcohol.trim() && !note.trim() && Object.values(custom).every((value) => value === "");

/** Angefangener Eintrag, solange die App offen ist. Er steht nur im Arbeitsspeicher des Browsers und gilt nur für dieses Konto. */
let unfinished: { owner: string; form: Form } | undefined;

/** Neuer Eintrag, oder mit `entry` ein vorhandener zum Ändern. `others` sind die Tropfen, die schon auf dem Blatt liegen. */
export function EntryForm({ fields, owner, entry, others = [] }: { fields: Field[]; owner: string; entry?: Entry; others?: Drop[] }) {
  const [form, setForm] = useState(() => (entry ? filled(entry) : unfinished?.owner === owner ? unfinished.form : empty()));
  const shown = fields.filter(({ id, archived }) => !archived || (entry && id in entry.custom));

  const [state, save, pending] = useActionState(async (): Promise<State> => {
    const timeZone = entry?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      const draft = { ...form, before: entry?.occurred_at ?? null, timeZone };
      const result = await (entry ? changeEntry(draft) : createEntry(draft));
      if ("error" in result) return result;
      // Sofort, denn wer die Seite inzwischen verlassen hat, erlebt den Übergang darunter nicht mehr.
      if (unfinished?.form.id === form.id) unfinished = undefined;
      // Als Übergang, damit das Formular erst leer wird, wenn auch die neue Liste da ist. Sonst verschwände der Tropfen kurz.
      startTransition(() => setForm(empty()));
      return { saved: dropOf(form) };
    } catch (error) {
      unstable_rethrow(error); // Weiterleitungen sind für Next.js auch Fehler.
      return { error: OFFLINE };
    }
  }, {});

  // Effekte laufen nur im Browser. Auf dem Server gehörte diese Variable allen gemeinsam.
  useEffect(() => {
    if (!entry) unfinished = { owner, form };
  }, [entry, owner, form]);

  // Während des Speicherns ändert sich nichts, sonst ginge das später Getippte verloren. „disabled“ nähme der Tastatur die Stelle.
  const edit = (update: (current: Form) => Form) => {
    if (!pending) setForm(update);
  };
  const change = (values: Partial<Form>) => edit((current) => ({ ...current, ...values }));
  const setCustom = (id: string, value: string | boolean) => edit((current) => ({ ...current, custom: { ...current.custom, [id]: value } }));
  const addCaffeine = (amount: number) =>
    edit((current) => {
      const before = current.caffeine.trim();
      return /^\d*$/.test(before) ? { ...current, caffeine: String(Number(before) + amount) } : current;
    });

  // Beim Tippen liest das Feld selbst vor, was darin steht. Nach Plus und Minus sagt es sonst niemand.
  const [poured, setPoured] = useState("");
  const pour = (by: 1 | -1) => {
    const alcohol = stepped(form.alcohol, by);
    change({ alcohol });
    setPoured(alcohol === "1" ? "1 Glas" : `${alcohol} Gläser`);
  };

  // Der neue Tropfen behält seine Kennung. Beim Speichern bleibt er deshalb liegen, wo er beim Ausfüllen gewachsen ist.
  const blank = !entry && isBlank(form);
  const drops = layers(blank ? null : dropOf(form), state.saved, others);
  const saved = pending ? undefined : state.saved?.id;
  const error = pending ? undefined : state.error;
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!saved) return;
    const { top, bottom } = sheet.current!.getBoundingClientRect();
    if (top < 0 || bottom > innerHeight) sheet.current!.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [saved]);

  /** Alle drei Reihen erklären sich selbst: Farbe, Größe und Rand der Knöpfe sind die des Tropfens auf dem Blatt. */
  const mark = (key: (typeof scales)[number]["key"], value: number) =>
    key === "mood" ? <Mark mood={value} energy={null} stress={null} full /> : key === "energy" ? <Mark mood={form.mood} energy={value} stress={null} /> : <Mark mood={form.mood} energy={null} stress={value} full />;

  return (
    <form className={styles.form} action={save} noValidate>
      <div ref={sheet} className={styles.sheet}>
        <Paper drops={drops} splash={saved} />
        <p role="status" className={styles.done}>{saved && blank && <><Icon name="check" />Gespeichert.</>}</p>
      </div>

      <WhenReady>
        <div className={styles.card}>
          {scales.map(({ key, name, words }) => (
            <div key={key} className={styles.scale} role="group" aria-labelledby={`${key}-name`}>
              <p className={styles.head} id={`${key}-name`}>{name} <span data-chosen={form[key] ? "" : undefined}>{form[key] && words[form[key] - 1]}</span></p>
              <div className={styles.rail}>
                {words.map((word, index) => (
                  <Choice key={word} chosen={form[key] === index + 1} label={`${index + 1}, ${word}`} onChoose={(chosen) => change({ [key]: chosen ? index + 1 : null })}>{mark(key, index + 1)}{index + 1}</Choice>
                ))}
              </div>
              <p className={styles.ends} aria-hidden="true"><span>{words[0]}</span><span>{words[4]}</span></p>
            </div>
          ))}
        </div>

        <div className={styles.card}>
          <Line name="Koffein in mg" id="caffeine">
            <input id="caffeine" inputMode="numeric" autoComplete="off" placeholder="0" readOnly={pending} value={form.caffeine} onChange={(event) => change({ caffeine: event.target.value })} />
          </Line>
          <div className={styles.drinks} role="group" aria-label="Koffein dazurechnen, ungefähre Werte">
            {drinks.map(([name, amount]) => (
              <button key={name} type="button" onClick={() => addCaffeine(amount)}>{name} <span>+{amount}</span></button>
            ))}
          </div>
        </div>

        <div className={styles.card}>
          <Line name="Alkohol in Gläsern" id="alcohol">
            <Step name="Ein Glas weniger" icon="minus" onStep={() => pour(-1)} />
            <input id="alcohol" inputMode="decimal" autoComplete="off" placeholder="0" readOnly={pending} value={form.alcohol} onChange={(event) => change({ alcohol: event.target.value })} />
            <Step name="Ein Glas mehr" icon="more" onStep={() => pour(1)} />
            <span className={styles.spoken} aria-live="polite">{poured}</span>
          </Line>

          {/* Die Minuten kommen vom Timer. Hier lassen sie sich nur berichtigen. */}
          {([["breathing", "breathing_minutes"], ["meditation", "meditation_minutes"]] as const).map(([key, column]) => entry && entry[column] !== null && (
            <Line key={key} name={`${kinds[key]} in Minuten`} id={key}>
              <input id={key} inputMode="numeric" autoComplete="off" readOnly={pending} value={form[key]} onChange={(event) => change({ [key]: event.target.value })} />
            </Line>
          ))}

          {shown.map(({ id, name, type }) =>
            type === "number" ? (
              <Line key={id} name={name} id={id}>
                <input id={id} inputMode="decimal" autoComplete="off" placeholder="0" readOnly={pending} value={String(form.custom[id] ?? "")} onChange={(event) => setCustom(id, event.target.value)} />
              </Line>
            ) : (
              <div key={id} className={styles.line} role="group" aria-labelledby={id}>
                <p id={id}>{name}</p>
                <div className={styles.either}>
                  {([[true, "Ja"], [false, "Nein"]] as const).map(([value, word]) => (
                    <Choice key={word} chosen={form.custom[id] === value} onChoose={(chosen) => setCustom(id, chosen ? value : "")}>{word}</Choice>
                  ))}
                </div>
              </div>
            ),
          )}
        </div>

        <div className={`${styles.card} ${styles.noted}`}>
          <label htmlFor="note">Notiz</label>
          <textarea id="note" rows={4} placeholder="Was war los?" readOnly={pending} value={form.note} onChange={(event) => change({ note: event.target.value })} />
        </div>

        <div className={`${styles.card} ${styles.when}`}>
          {form.local === null ? <p>Zeitpunkt <span>jetzt</span></p> : (
            <>
              <label htmlFor="time">Zeitpunkt</label>
              <input id="time" type="datetime-local" readOnly={pending} value={form.local} onChange={(event) => change({ local: event.target.value })} />
            </>
          )}
          {!entry && (
            <Button look="plain" onClick={() => change({ local: form.local === null ? localTime(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone) : null })}>
              {form.local === null ? "Andere Zeit wählen" : "Doch jetzt"}
            </Button>
          )}
        </div>
      </WhenReady>

      {error && <Notice tone="bad">{error}</Notice>}
      <Button type="submit" look="primary" pending={pending} >{entry ? "Änderungen speichern" : "Speichern"}</Button>
    </form>
  );
}

const Line = ({ name, id, children }: { name: string; id: string; children: ReactNode }) => <div className={styles.line}><label htmlFor={id}>{name}</label><div>{children}</div></div>;

const Step = ({ name, icon, onStep }: { name: string; icon: "minus" | "more"; onStep: () => void }) => (
  <button type="button" className={styles.step} aria-label={name} onClick={onStep}><Icon name={icon} /></button>
);

/** Ein zweiter Druck nimmt die Auswahl zurück, denn nichts ist Pflicht. */
function Choice({ chosen, label, onChoose, children }: { chosen: boolean; label?: string; onChoose: (chosen: boolean) => void; children: ReactNode }) {
  return <button type="button" aria-pressed={chosen} aria-label={label} onClick={() => onChoose(!chosen)}>{children}</button>;
}

export function DeleteEntry({ id }: { id: string }) {
  const [state, remove, pending] = useActionState(async (before: State): Promise<State> => {
    if (!window.confirm("Eintrag löschen? Das lässt sich nicht rückgängig machen.")) return before;
    try {
      const result = await deleteEntry(id);
      return "error" in result ? result : {};
    } catch (error) {
      unstable_rethrow(error); // Weiterleitungen sind für Next.js auch Fehler.
      return { error: "Keine Verbindung. Sieh im Tagebuch nach, ob es trotzdem geklappt hat." };
    }
  }, {});
  return (
    <form className={styles.remove} action={remove}>
      {state.error && !pending && <Notice tone="bad">{state.error}</Notice>}
      <Button type="submit" look="danger" pending={pending}>Eintrag löschen</Button>
    </form>
  );
}
