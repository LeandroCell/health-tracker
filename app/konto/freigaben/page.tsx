import type { Metadata } from "next";
import { getShares } from "../../../freigaben/daten";
import { ShareSwitches } from "../../../freigaben/schalter";
import { requirePerson } from "../../../konto/sitzung";
import { Page, Section } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Freigaben – Health Tracker" };

export default async function SharesPage() {
  await requirePerson();
  return (
    <Page title="Freigaben" back={{ href: "/konto", name: "Konto" }} intro="Was du hier einschaltest, darf das andere Konto der App sehen. Anfangs ist alles aus.">
      <Section title="Deine Messwerte" footnote="Freigegeben sind die Tageswerte aller Tage, auch der vergangenen. Schaltest du einen Messwert aus, ist er sofort nicht mehr zu sehen. Gewicht, Tagebuch, Notizen, Fotos und Ernährung lassen sich nicht freigeben.">
        <ShareSwitches shares={await getShares()} />
      </Section>
    </Page>
  );
}
