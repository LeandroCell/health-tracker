import type { Metadata } from "next";
import { FoodLookup } from "../../../ernaehrung/nachschlagen";
import { requirePerson } from "../../../konto/sitzung";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Ernährung – Health Tracker" };

export default async function NutritionPage() {
  await requirePerson();
  return (
    <Page title="Ernährung" back={{ href: "/eintragen", name: "Eintragen" }} intro="Scanne den Barcode einer Packung oder tipp die Nummer darunter ein.">
      <FoodLookup />
    </Page>
  );
}
