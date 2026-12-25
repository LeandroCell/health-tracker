import type { Metadata } from "next";
import { getGoals } from "../../../../ernaehrung/protokoll-daten";
import { GoalsForm } from "../../../../ernaehrung/ziele";
import { requirePerson } from "../../../../konto/sitzung";
import { Page } from "../../../../ui/bausteine";

export const metadata: Metadata = { title: "Ziele – Health Tracker" };

export default async function GoalsPage() {
  await requirePerson();
  return (
    <Page title="Ziele" back={{ href: "/eintragen/ernaehrung", name: "Ernährung" }} intro="Alles freiwillig. Ein leeres Feld heißt kein Ziel.">
      <GoalsForm goals={await getGoals()} />
    </Page>
  );
}
