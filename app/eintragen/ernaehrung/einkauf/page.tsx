import type { Metadata } from "next";
import { ShoppingList } from "../../../../ernaehrung/einkauf";
import { getShopping } from "../../../../ernaehrung/rezept-daten";
import { requirePerson } from "../../../../konto/sitzung";
import { Page } from "../../../../ui/bausteine";

export const metadata: Metadata = { title: "Einkaufsliste – Health Tracker" };

export default async function ShoppingPage() {
  await requirePerson();
  return (
    <Page title="Einkaufsliste" back={{ href: "/eintragen/ernaehrung", name: "Ernährung" }}>
      <ShoppingList items={await getShopping()} />
    </Page>
  );
}
