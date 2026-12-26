"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { send } from "../gewohnheiten/haken";
import { WhenReady } from "../tagebuch/bereit";
import { Actions, ButtonLink, Empty, List, Notice, Section } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import styles from "./ernaehrung.module.css";
import { type Recipe, parsePortions, recipeDetail, recipeShares } from "./rezept";
import { logRecipe, shopRecipe } from "./rezept-aktionen";
import { SmallSlice } from "./scheibe";
import { PAGE, dayName, useAttempt, useDay, zone } from "./tag";
import { NumberLine } from "./zeile";

const NEW_RECIPE = `${PAGE}/rezept`;

type Attempt = ReturnType<typeof useAttempt>;
type Use = { tag?: string; first: string; eat: Attempt; shop: Attempt };

/** Portionen eintragen oder auf die Einkaufsliste setzen. Jeder Knopf hat seinen eigenen Versuch und damit eigene Kennungen. */
function UseRecipe({ recipe, tag, first, eat, shop }: { recipe: Recipe } & Use) {
  const { today, day } = useDay(tag, first);
  const [portions, setPortions] = useState("1");
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const [done, setDone] = useState<string>();
  const [which, setWhich] = useState<"eat" | "shop">();
  const [pending, start] = useTransition();
  const label = dayName(day, today);

  const run = (action: "eat" | "shop") => {
    // Erst leeren: Ein Screenreader liest dieselbe Meldung sonst kein zweites Mal vor.
    setDone(undefined);
    setFailed(undefined);
    const checked = parsePortions(portions);
    setError("error" in checked ? checked.error : undefined);
    if ("error" in checked) return;
    const amount = checked.portions.toLocaleString("de-DE");
    const words = `${amount} ${checked.portions === 1 ? "Portion" : "Portionen"} „${recipe.name}“`;
    setWhich(action);
    start(async () => {
      const problem = action === "eat"
        ? await send(() => logRecipe(eat.idFor(`${recipe.id} ${checked.portions} ${day}`), recipe.id, portions, zone(), day))
        : await send(() => shopRecipe(shop.idFor(`${recipe.id} ${checked.portions}`), recipe.id, portions));
      if (problem) return setFailed(problem);
      (action === "eat" ? eat : shop).finish();
      setDone(action === "eat" ? `${words} eingetragen.` : `${words} auf der Einkaufsliste.`);
    });
  };

  return (
    <div className={styles.entryForm}>
      <WhenReady>
        <form className={styles.use} noValidate onSubmit={(event) => {
          event.preventDefault();
          if (!pending) run("eat");
        }}>
          <NumberLine label="Portionen" value={portions} error={error} inputMode="decimal" onChange={(event) => setPortions(event.target.value)} />
          {day !== today && <p className={styles.hint}>Für {label === "Gestern" ? "gestern" : label}.</p>}
          {/* Bis die Antwort da ist, sind beide Knöpfe gesperrt: Sonst ließe sich derselbe Versuch zweimal schicken. */}
          <div className={styles.buttons}>
            <Button type="submit" pending={pending && which === "eat"} aria-disabled={pending}>Eintragen</Button>
            <Button icon="clipboard" pending={pending && which === "shop"} aria-disabled={pending} onClick={() => !pending && run("shop")}>Auf die Einkaufsliste</Button>
          </div>
        </form>
      </WhenReady>
      {failed && <Notice tone="bad">{failed}</Notice>}
      {done && <Notice tone="good">{done}</Notice>}
    </div>
  );
}

/** Der Name führt zum Ändern, „Eintragen“ öffnet darunter das Feld für die Portionen. */
function RecipeRow({ recipe, open, onToggle, ...use }: { recipe: Recipe; open: boolean; onToggle: () => void } & Use) {
  const id = useId();
  return (
    <li>
      <div className={styles.own}>
        <Link className={styles.entry} href={`${NEW_RECIPE}/${recipe.id}`} aria-labelledby={`${id}n`} aria-describedby={`${id}d`}>
          <SmallSlice shares={recipeShares(recipe.ingredients)} />
          <span className={styles.entryText}>
            <span className={styles.entryName} id={`${id}n`}>{recipe.name}</span>
            <span className={styles.entryDetail} id={`${id}d`}>{recipeDetail(recipe)}</span>
          </span>
        </Link>
        <Button aria-expanded={open} aria-label={`${recipe.name} eintragen`} onClick={onToggle}>Eintragen</Button>
      </div>
      {open && <UseRecipe recipe={recipe} {...use} />}
    </li>
  );
}

export function Recipes({ recipes, tag, first }: { recipes: Recipe[]; tag?: string; first: string }) {
  const [open, setOpen] = useState<string>();
  // Hier und nicht in der Zeile: Nach einem Netzfehler überleben die Kennungen auch das Zu- und Aufklappen.
  const eat = useAttempt();
  const shop = useAttempt();
  const add = <ButtonLink href={NEW_RECIPE} icon="plus">Rezept anlegen</ButtonLink>;
  const list = <ButtonLink href={`${PAGE}/einkauf`} icon="clipboard">Einkaufsliste</ButtonLink>;
  return (
    <Section title="Rezepte">
      {recipes.length === 0
        ? <Empty icon="book" title="Noch keine Rezepte" action={<>{add}{list}</>}>Ein Rezept fasst deine eigenen Produkte zusammen. So trägst du alles auf einmal ein.</Empty>
        : (
          <>
            <List label="Rezepte">
              {recipes.map((recipe) => (
                <RecipeRow key={recipe.id} recipe={recipe} open={open === recipe.id} onToggle={() => setOpen(open === recipe.id ? undefined : recipe.id)} tag={tag} first={first} eat={eat} shop={shop} />
              ))}
            </List>
            <Actions>{add}{list}</Actions>
          </>
        )}
    </Section>
  );
}
