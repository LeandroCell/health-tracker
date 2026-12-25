"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Problem, SubmitButton } from "../konto/formulare";
import konto from "../konto/konto.module.css";
import { changeEntry, createEntry, deleteEntry } from "./aktionen";
import { type Draft, type Entry, type Field, scales } from "./eintrag";
import styles from "./tagebuch.module.css";
import { WhenReady } from "./bereit";
import { kinds } from "./uebung";
import { localTime } from "./zeit";

const OFFLINE = "Keine Verbindung. Deine Eingaben stehen noch hier, versuch es gleich noch einmal. Hilft das nicht, lade die Seite neu.";

/** Richtwerte der EU-Behörde für Lebensmittelsicherheit (EFSA, 2015) für übliche Portionen. Marken nach Packungsangabe, siehe docs/decisions.md. */
const drinks = [
  ["Kaffee", 90], ["Espresso", 80], ["Schwarztee", 50], ["Cola", 40], ["Energydrink", 80],
  ["LevlUp 8 g", 200], ["Monster 0,5 l", 160], ["Red Bull 0,25 l", 80],
  ["Kong Strong 0,33 l", 106], ["Kong Strong 0,5 l", 160], ["Effect 0,33 l", 106],
] as const;

type State = { error?: string; saved?: boolean };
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

/** Angefangener Eintrag, solange die App offen ist. Er steht nur im Arbeitsspeicher des Browsers und gilt nur für dieses Konto. */
let unfinished: { owner: string; form: Form } | undefined;

/** Neuer Eintrag, oder mit `entry` ein vorhandener zum Ändern. */
export function EntryForm({ fields, owner, entry }: { fields: Field[]; owner: string; entry?: Entry }) {
  const [form, setForm] = useState(() => (entry ? filled(entry) : unfinished?.owner === owner ? unfinished.form : empty()));
  const shown = fields.filter(({ id, archived }) => !archived || (entry && id in entry.custom));

  const [state, save, pending] = useActionState(async (): Promise<State> => {
    const timeZone = entry?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      const draft = { ...form, before: entry?.occurred_at ?? null, timeZone };
      const result = await (entry ? changeEntry(draft) : createEntry(draft));
      if ("error" in result) return result;
      setForm(empty());
      return { saved: true };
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

  return (
    <form className={`${konto.form} ${styles.form}`} action={save} noValidate>
      <WhenReady>
        {scales.map(({ key, name, words }) => (
          <div key={key} role="group" aria-labelledby={`${key}-name`}>
            <p className={styles.name} id={`${key}-name`}>
              {name} <span className={styles.word}>{form[key] ? words[form[key] - 1] : `1 ${words[0]}, 5 ${words[4]}`}</span>
            </p>
            <div className={styles.scale}>
              {words.map((word, index) => (
                <Choice key={word} chosen={form[key] === index + 1} label={`${index + 1}, ${word}`} onChoose={(chosen) => change({ [key]: chosen ? index + 1 : null })}>{index + 1}</Choice>
              ))}
            </div>
          </div>
        ))}

        <div>
          <label htmlFor="caffeine">Koffein in mg</label>
          <input id="caffeine" inputMode="numeric" autoComplete="off" readOnly={pending} value={form.caffeine} onChange={(event) => change({ caffeine: event.target.value })} />
          <div className={styles.quick} role="group" aria-label="Koffein dazurechnen, ungefähre Werte">
            {drinks.map(([name, amount]) => (
              <button key={name} type="button" className={konto.secondary} onClick={() => addCaffeine(amount)}>{name} +{amount}</button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="alcohol">Alkohol in Gläsern</label>
          <input id="alcohol" inputMode="decimal" autoComplete="off" readOnly={pending} value={form.alcohol} onChange={(event) => change({ alcohol: event.target.value })} />
        </div>

        {/* Die Minuten kommen vom Timer. Hier lassen sie sich nur berichtigen. */}
        {([["breathing", "breathing_minutes"], ["meditation", "meditation_minutes"]] as const).map(([key, column]) => entry && entry[column] !== null && (
          <div key={key}>
            <label htmlFor={key}>{kinds[key]} in Minuten</label>
            <input id={key} inputMode="numeric" autoComplete="off" readOnly={pending} value={form[key]} onChange={(event) => change({ [key]: event.target.value })} />
          </div>
        ))}

        {shown.map(({ id, name, type }) =>
          type === "number" ? (
            <div key={id}>
              <label htmlFor={id}>{name}</label>
              <input id={id} inputMode="decimal" autoComplete="off" readOnly={pending} value={String(form.custom[id] ?? "")} onChange={(event) => setCustom(id, event.target.value)} />
            </div>
          ) : (
            <div key={id} role="group" aria-labelledby={id}>
              <p className={styles.name} id={id}>{name}</p>
              <div className={styles.scale}>
                {([[true, "Ja"], [false, "Nein"]] as const).map(([value, word]) => (
                  <Choice key={word} chosen={form.custom[id] === value} onChoose={(chosen) => setCustom(id, chosen ? value : "")}>{word}</Choice>
                ))}
              </div>
            </div>
          ),
        )}

        <div>
          <label htmlFor="note">Notiz</label>
          <textarea id="note" rows={3} readOnly={pending} value={form.note} onChange={(event) => change({ note: event.target.value })} />
        </div>

        <div>
          {form.local === null ? <p className={styles.name}>Zeitpunkt <span className={styles.word}>jetzt</span></p> : (
            <>
              <label htmlFor="time">Zeitpunkt</label>
              <input id="time" type="datetime-local" readOnly={pending} value={form.local} onChange={(event) => change({ local: event.target.value })} />
            </>
          )}
          {!entry && (
            <button type="button" className={konto.secondary} onClick={() => change({ local: form.local === null ? localTime(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone) : null })}>
              {form.local === null ? "Andere Zeit wählen" : "Doch jetzt"}
            </button>
          )}
        </div>

      </WhenReady>

      <Problem>{pending ? undefined : state.error}</Problem>
      <SubmitButton pending={pending}>{entry ? "Änderungen speichern" : "Speichern"}</SubmitButton>
      <p role="status" className={konto.note}>{state.saved && !pending ? "Gespeichert." : ""}</p>
    </form>
  );
}

/** Ein zweiter Druck nimmt die Auswahl zurück, denn nichts ist Pflicht. */
function Choice({ chosen, label, onChoose, children }: { chosen: boolean; label?: string; onChoose: (chosen: boolean) => void; children: React.ReactNode }) {
  return <button type="button" className={chosen ? konto.primary : konto.secondary} aria-pressed={chosen} aria-label={label} onClick={() => onChoose(!chosen)}>{children}</button>;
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
    <form className={konto.form} action={remove}>
      <Problem>{pending ? undefined : state.error}</Problem>
      <SubmitButton pending={pending} look="secondary">Eintrag löschen</SubmitButton>
    </form>
  );
}
