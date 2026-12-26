"use client";

import { unstable_rethrow } from "next/navigation";
import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";
import { WhenReady } from "../tagebuch/bereit";
import { ButtonLink, Empty, Field, Notice, Section } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { Icon } from "../ui/symbole";
import type { FoodRow } from "./eigene";
import styles from "./ernaehrung.module.css";
import { type Ingredient, type ItemDraft, MAX_ITEMS, type Recipe, type RecipeErrors, parseRecipe } from "./rezept";
import { deleteRecipe, saveRecipe } from "./rezept-aktionen";

const OFFLINE = "Keine Verbindung. Deine Eingaben stehen noch hier, versuch es gleich noch einmal.";
const KEEP = "keep";

/**
 * `choice` ist ein eigenes Produkt, KEEP für die gespeicherte Zutat oder leer. `kept` ist die gespeicherte Zutat, damit man zurückwechseln kann.
 * `id` gilt für ein gewähltes Produkt und bleibt bis zum Erfolg gleich. So ergibt ein zweites Senden dasselbe Rezept.
 */
type Line = { key: string; id: string; choice: string; amount: string; kept?: Ingredient };

const typed = (value: number) => String(value).replace(".", ",");

/** Natives Auswahlfeld: Auf dem iPhone öffnet es das Rad des Systems. */
function SelectField({ label, error, children, ...select }: ComponentProps<"select"> & { label: string; error?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className={styles.select}>
      <label htmlFor={select.id ?? id}>{label}</label>
      <span className={styles.picker}>
        <select id={id} {...select} aria-invalid={error ? true : undefined} aria-describedby={error && `${id}e`}>{children}</select>
        <Icon name="next" className={styles.chevron} />
      </span>
      {error && <p id={`${id}e`} role="alert">{error}</p>}
    </div>
  );
}

/** Neues Rezept, oder mit `recipe` ein vorhandenes zum Ändern. Die Kennung bleibt bis zum Erfolg gleich. */
export function RecipeForm({ foods, recipe }: { foods: FoodRow[]; recipe?: Recipe }) {
  const prefix = useId();
  const counter = useRef(0);
  const [id] = useState(() => recipe?.id ?? crypto.randomUUID());
  const [name, setName] = useState(recipe?.name ?? "");
  const [portions, setPortions] = useState(String(recipe?.portions ?? 1));
  const [lines, setLines] = useState<Line[]>(() => recipe
    ? recipe.ingredients.map((item, position) => ({ key: `k${position}`, id: crypto.randomUUID(), choice: KEEP, amount: typed(item.amount), kept: item }))
    : [{ key: "n0", id: crypto.randomUUID(), choice: "", amount: "" }]);
  const [errors, setErrors] = useState<RecipeErrors>({});
  // Ein Objekt, damit derselbe Zielort ein zweites Mal greift.
  const [focus, setFocus] = useState<{ id: string }>();
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const add = useRef<HTMLButtonElement>(null);

  // Wer unten auf „Speichern“ tippt, sieht sonst nicht, welches Feld oben nicht passt.
  useEffect(() => {
    const field = form.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    if (field) field.focus();
    else if (errors.items) add.current?.focus();
  }, [errors]);
  // Nach dem Hinzufügen oder Entfernen einer Zutat bleibt der Fokus bei den Zutaten.
  useEffect(() => {
    if (focus) (document.getElementById(focus.id) ?? add.current)?.focus();
  }, [focus]);

  if (!recipe && foods.length === 0) {
    return (
      <Empty icon="fork" title="Noch keine eigenen Produkte" action={<ButtonLink href="/eintragen/ernaehrung/produkt" icon="plus">Produkt anlegen</ButtonLink>}>
        Ein Rezept besteht aus deinen eigenen Produkten. Leg zuerst die Zutaten als Produkte an.
      </Empty>
    );
  }

  const unitOf = ({ choice, kept }: Line) => choice === KEEP
    ? kept?.unit
    : foods.find((food) => food.id === choice)?.unit;
  const change = (key: string, values: Partial<Line>) => {
    if (!pending) setLines((current) => current.map((line) => (line.key === key ? { ...line, ...values } : line)));
  };
  // Die Meldungen hängen an der Stelle einer Zutat. Verschieben sich die Stellen, passen sie nicht mehr.
  const withoutItemErrors = () => setErrors(({ id: problem, name: nameError, portions: portionsError }) => ({ id: problem, name: nameError, portions: portionsError }));
  const addLine = () => {
    if (pending) return;
    const key = `n${++counter.current}`;
    setLines((current) => [...current, { key, id: crypto.randomUUID(), choice: "", amount: "" }]);
    withoutItemErrors();
    setFocus({ id: `${prefix}${key}` });
  };
  const removeLine = (index: number) => {
    if (pending) return;
    const next = lines[index + 1] ?? lines[index - 1];
    setLines((current) => current.filter((_, at) => at !== index));
    withoutItemErrors();
    setFocus({ id: next ? `${prefix}${next.key}` : `${prefix}add` });
  };

  const draft = () => ({
    id, name, portions,
    items: lines.map(({ id, choice, amount, kept }): ItemDraft => (choice === KEEP && kept ? { id: kept.id, amount } : { id, food: choice, amount })),
  });
  const save = () => {
    const checked = parseRecipe(draft());
    if ("errors" in checked) return setErrors(checked.errors);
    setErrors({});
    start(async () => {
      try {
        const result = await saveRecipe(draft());
        setErrors("errors" in result ? result.errors : { id: result.error });
      } catch (error) {
        unstable_rethrow(error); // Nach dem Speichern geht es weiter zur Ernährung. Auch das ist für Next.js ein Fehler.
        setErrors({ id: OFFLINE });
      }
    });
  };

  const problem = pending ? undefined : errors.id;
  return (
    <form ref={form} noValidate onSubmit={(event) => {
      event.preventDefault();
      if (!pending) save();
    }}>
      <Section title="Rezept">
        <WhenReady>
          <Field label="Name" value={name} error={errors.name} readOnly={pending} autoComplete="off" onChange={(event) => setName(event.target.value)} />
          <Field label="Portionen" hint="Für so viele Portionen gelten die Mengen unten." inputMode="numeric" value={portions} error={errors.portions} readOnly={pending}
            autoComplete="off" onChange={(event) => setPortions(event.target.value)} />
        </WhenReady>
      </Section>
      <Section title="Zutaten">
        <WhenReady>
          <p className={styles.hint}>Mengen für alle Portionen zusammen, in der Einheit des Produkts.</p>
          <ul role="list" className={styles.lines}>
            {lines.map((line, index) => {
              const unit = unitOf(line);
              return (
                <li key={line.key}>
                  <fieldset className={styles.card}>
                    <legend className={styles.srOnly}>Zutat {index + 1}</legend>
                    <p className={styles.lineHead} aria-hidden="true">Zutat {index + 1}</p>
                    <SelectField label="Produkt" id={`${prefix}${line.key}`} value={line.choice} error={errors[`food${index}`]}
                      onChange={(event) => change(line.key, { choice: event.target.value })}>
                      <option value="">Produkt wählen</option>
                      {line.kept && <option value={KEEP}>{line.kept.name} (wie gespeichert)</option>}
                      {foods.map((food) => <option key={food.id} value={food.id}>{food.brand ? `${food.name} (${food.brand})` : food.name}</option>)}
                    </SelectField>
                    <Field label={unit ? `Menge in ${unit}` : "Menge"} inputMode="decimal" value={line.amount} error={errors[`amount${index}`]} readOnly={pending}
                      autoComplete="off" onChange={(event) => change(line.key, { amount: event.target.value })} />
                    <Button look="plain" icon="minus" aria-label={`Zutat ${index + 1} entfernen`} onClick={() => removeLine(index)}>Entfernen</Button>
                  </fieldset>
                </li>
              );
            })}
          </ul>
          {errors.items && <p className={styles.problem} role="alert">{errors.items}</p>}
          {lines.length < MAX_ITEMS && foods.length > 0 && (
            <div><Button ref={add} id={`${prefix}add`} icon="plus" onClick={addLine}>Zutat hinzufügen</Button></div>
          )}
        </WhenReady>
      </Section>
      <div className={styles.submit}>
        {problem && <Notice tone="bad">{problem}</Notice>}
        <Button type="submit" look="primary" pending={pending}>{recipe ? "Änderungen speichern" : "Speichern"}</Button>
      </div>
    </form>
  );
}

export function DeleteRecipe({ id, name }: { id: string; name: string }) {
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const remove = () => {
    if (!window.confirm(`„${name}“ löschen? Das lässt sich nicht rückgängig machen.`)) return;
    start(async () => {
      try {
        setProblem((await deleteRecipe(id)).error);
      } catch (error) {
        unstable_rethrow(error); // Nach dem Löschen geht es weiter zur Ernährung.
        setProblem("Keine Verbindung. Sieh bei den Rezepten nach, ob es trotzdem geklappt hat.");
      }
    });
  };
  return (
    <div className={styles.submit}>
      {problem && !pending && <Notice tone="bad">{problem}</Notice>}
      <Button look="danger" pending={pending} onClick={remove}>Rezept löschen</Button>
    </div>
  );
}
