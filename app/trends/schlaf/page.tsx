import type { Metadata } from "next";
import { Suspense } from "react";
import { localDay, parsePeriod } from "../../../diagramme/zeitraum";
import { RefreshOnReturn } from "../../../heute/aktualisieren";
import { requirePerson } from "../../../konto/sitzung";
import { SleepHistory, SleepLoading, SleepOverview, TIME_ZONE } from "../../../schlaf/uebersicht";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Schlaf – Health Tracker" };

export default async function SleepPage({ searchParams }: PageProps<"/trends/schlaf">) {
  await requirePerson();
  const today = localDay(new Date(), TIME_ZONE);
  const period = parsePeriod(await searchParams, today);
  return (
    <Page title="Schlaf" back={{ href: "/trends", name: "Trends" }}>
      <RefreshOnReturn />
      <Suspense fallback={<SleepLoading height={690} />}><SleepOverview /></Suspense>
      <Suspense fallback={<SleepLoading height={360} />}><SleepHistory period={period} today={today} /></Suspense>
    </Page>
  );
}
