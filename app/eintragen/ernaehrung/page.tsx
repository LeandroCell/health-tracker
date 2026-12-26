import type { Metadata } from "next";
import { localDay } from "../../../diagramme/zeitraum";
import { getFoods } from "../../../ernaehrung/daten";
import { OwnFoods } from "../../../ernaehrung/liste";
import { FoodLookup } from "../../../ernaehrung/nachschlagen";
import { getGoals, getLog, isDay } from "../../../ernaehrung/protokoll-daten";
import { getRecipes } from "../../../ernaehrung/rezept-daten";
import { Recipes } from "../../../ernaehrung/rezepte";
import { DayView } from "../../../ernaehrung/tag";
import { shiftDay } from "../../../heute/rechnen";
import { requirePerson } from "../../../konto/sitzung";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Ernährung – Health Tracker" };

export default async function NutritionPage({ searchParams }: PageProps<"/eintragen/ernaehrung">) {
  await requirePerson();
  // Heute in Berlin, bis der Browser übernimmt. Morgen ist anderswo schon heute, mehr nicht.
  const first = localDay(new Date(), "Europe/Berlin");
  const wanted = (await searchParams).tag;
  const tag = isDay(wanted) && wanted <= shiftDay(first, 1) && wanted >= "2000-01-02" ? wanted : undefined;
  const [entries, goals, foods, recipes] = await Promise.all([getLog(tag ?? first), getGoals(), getFoods(), getRecipes()]);
  return (
    <Page title="Ernährung" back={{ href: "/eintragen", name: "Eintragen" }} intro="Die Schale zeigt Energie, die Frucht Eiweiß, Fett und Kohlenhydrate, der Pegel Wasser.">
      <DayView entries={entries} goals={goals} tag={tag} first={first} />
      <Recipes recipes={recipes} tag={tag} first={first} />
      <OwnFoods foods={foods} tag={tag} first={first} />
      <FoodLookup tag={tag} first={first} />
    </Page>
  );
}
