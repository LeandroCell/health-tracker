import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFoods } from "../../../../../ernaehrung/daten";
import { getRecipe } from "../../../../../ernaehrung/rezept-daten";
import { DeleteRecipe, RecipeForm } from "../../../../../ernaehrung/rezept-formular";
import { requirePerson } from "../../../../../konto/sitzung";
import { isId } from "../../../../../tagebuch/eintrag";
import { Page } from "../../../../../ui/bausteine";

export const metadata: Metadata = { title: "Rezept ändern – Health Tracker" };

export default async function RecipePage({ params }: PageProps<"/eintragen/ernaehrung/rezept/[id]">) {
  await requirePerson();
  const { id } = await params;
  if (!isId(id)) notFound();
  const [recipe, foods] = await Promise.all([getRecipe(id), getFoods()]);
  if (!recipe) notFound();
  return (
    <Page title="Rezept ändern" back={{ href: "/eintragen/ernaehrung", name: "Ernährung" }} intro="Gespeicherte Zutaten bleiben, wie sie sind, auch wenn sich das Produkt ändert.">
      <RecipeForm foods={foods} recipe={recipe} />
      <DeleteRecipe id={id} name={recipe.name} />
    </Page>
  );
}
