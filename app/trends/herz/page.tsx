import type { Metadata } from "next";
import { Suspense } from "react";
import { localDay, parsePeriod } from "../../../diagramme/zeitraum";
import { HeartHistory, HeartLoading, HeartOverview, TIME_ZONE } from "../../../herz/uebersicht";
import { RefreshOnReturn } from "../../../heute/aktualisieren";
import { requirePerson } from "../../../konto/sitzung";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Herz und Körper – Health Tracker" };

export default async function HeartPage({ searchParams }: PageProps<"/trends/herz">) {
  await requirePerson();
  const today = localDay(new Date(), TIME_ZONE);
  const period = parsePeriod(await searchParams, today);
  return (
    <Page title="Herz und Körper" back={{ href: "/trends", name: "Trends" }}>
      <RefreshOnReturn />
      <Suspense fallback={<HeartLoading height={760} />}><HeartOverview /></Suspense>
      <Suspense fallback={<HeartLoading height={520} />}><HeartHistory period={period} today={today} /></Suspense>
    </Page>
  );
}
