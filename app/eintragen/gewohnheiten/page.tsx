import type { Metadata } from "next";
import { Suspense } from "react";
import { localDay } from "../../../diagramme/zeitraum";
import { HabitsView } from "../../../gewohnheiten/ansicht";
import { getHabits } from "../../../gewohnheiten/daten";
import { RefreshOnReturn } from "../../../heute/aktualisieren";
import { requirePerson } from "../../../konto/sitzung";
import { Loading, Page, Skeleton } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Gewohnheiten – Health Tracker" };

const Habits = async () => <HabitsView habits={await getHabits()} today={localDay(new Date(), "Europe/Berlin")} />;

export default async function HabitsPage() {
  await requirePerson();
  return (
    <Page title="Gewohnheiten" back={{ href: "/eintragen", name: "Eintragen" }}>
      <RefreshOnReturn />
      <Suspense fallback={<Loading><Skeleton height={640} /></Loading>}><Habits /></Suspense>
    </Page>
  );
}
