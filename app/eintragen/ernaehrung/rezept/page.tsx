import type { Metadata } from "next";
import { getFoods } from "../../../../ernaehrung/daten";
import { RecipeForm } from "../../../../ernaehrung/rezept-formular";
import { requirePerson } from "../../../../konto/sitzung";
import { Page } from "../../../../ui/bausteine";

export const metadata: Metadata = { title: "Rezept anlegen – Health Tracker" };

export default async function NewRecipePage() {
  await requirePerson();
  return (
    <Page title="Rezept anlegen" back={{ href: "/eintragen/ernaehrung", name: "Ernährung" }} intro="Aus deinen eigenen Produkten. Ein Rezept mit einer Portion ist eine Vorlage, etwa fürs Frühstück.">
      <RecipeForm foods={await getFoods()} />
    </Page>
  );
}
