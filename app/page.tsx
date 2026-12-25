import type { Metadata } from "next";
import { Suspense } from "react";
import { RefreshOnReturn } from "../heute/aktualisieren";
import { LastTransfer } from "../heute/uebertragung";
import { Overview, OverviewLoading } from "../heute/uebersicht";
import { requirePerson } from "../konto/sitzung";
import { Loading, Page, Section, Skeleton } from "../ui/bausteine";

export const metadata: Metadata = { title: "Heute – Health Tracker" };

const day = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" });

export default async function TodayPage() {
  await requirePerson();
  return (
    <Page title="Heute" eyebrow={day.format(new Date())}>
      <RefreshOnReturn />
      <Suspense fallback={<OverviewLoading />}><Overview /></Suspense>
      <Section title="Übertragung">
        <Suspense fallback={<Loading><Skeleton height={76} /></Loading>}><LastTransfer /></Suspense>
      </Section>
    </Page>
  );
}
