import type { Metadata } from "next";
import { Suspense } from "react";
import { RefreshOnReturn } from "../heute/aktualisieren";
import { Recovery } from "../heute/erholung";
import { LastTransfer } from "../heute/uebertragung";
import { requirePerson } from "../konto/sitzung";
import { List, Loading, Page, Row, Section, Skeleton } from "../ui/bausteine";

export const metadata: Metadata = { title: "Heute – Health Tracker" };

const day = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" });

export default async function TodayPage() {
  await requirePerson();
  return (
    <Page title="Heute" eyebrow={day.format(new Date())}>
      <RefreshOnReturn />
      <Recovery />
      <Section title="Übertragung">
        <Suspense fallback={<Loading><Skeleton height={76} /></Loading>}><LastTransfer /></Suspense>
      </Section>
      <Section title="Bald hier" footnote="Angekommene Werte sind schon gespeichert, die Anzeige bauen wir als Nächstes.">
        <List>
          <Row name="Schlaf" detail="Wie lange du geschlafen hast" badge={{ icon: "moon", color: "#5856d6" }} />
          <Row name="Ruhepuls" detail="Schläge pro Minute in Ruhe" badge={{ icon: "heart", color: "#d7263d" }} />
          <Row name="HRV" detail="Schwankung zwischen den Herzschlägen" badge={{ icon: "pulse", color: "#a046b8" }} />
          <Row name="Schritte" detail="Über den ganzen Tag" badge={{ icon: "steps", color: "#b84f14" }} />
        </List>
      </Section>
    </Page>
  );
}
