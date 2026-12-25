import type { Metadata } from "next";
import { FoodForm } from "../../../../ernaehrung/produkt";
import { requirePerson } from "../../../../konto/sitzung";
import { Page } from "../../../../ui/bausteine";

export const metadata: Metadata = { title: "Produkt anlegen – Health Tracker" };

export default async function NewFoodPage() {
  await requirePerson();
  return (
    <Page title="Produkt anlegen" back={{ href: "/eintragen/ernaehrung", name: "Ernährung" }} intro="Für Produkte, die Open Food Facts nicht kennt oder die keinen Barcode haben.">
      <FoodForm />
    </Page>
  );
}
