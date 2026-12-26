import type { Metadata } from "next";
import { loadHabits } from "../../gewohnheiten/heute";
import { RefreshOnReturn } from "../../heute/aktualisieren";
import { MorningReport } from "../../heute/berichte";
import { requirePerson } from "../../konto/sitzung";
import { Page } from "../../ui/bausteine";

export const metadata: Metadata = { title: "Morgenbericht – Health Tracker" };

export default async function MorningPage() {
  await requirePerson();
  return (
    <Page title="Morgenbericht" back={{ href: "/", name: "Heute" }}>
      <RefreshOnReturn />
      <MorningReport habits={loadHabits()} />
    </Page>
  );
}
