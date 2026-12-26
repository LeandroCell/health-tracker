import type { Metadata } from "next";
import { requirePerson } from "../../konto/sitzung";
import { typicalTimes } from "../../schlaf/phasen";
import { getPhaseNights } from "../../schlaf/werte";
import { PAGE, getCaffeine, getEntries, getFields } from "../../tagebuch/daten";
import { EntryForm } from "../../tagebuch/formular";
import { courseOf } from "../../tagebuch/koffein";
import { EntryList, EntryPages } from "../../tagebuch/liste";
import { CaffeineCourse } from "../../tagebuch/verlauf";
import { Actions, ButtonLink, Page, Section } from "../../ui/bausteine";

export const metadata: Metadata = { title: "Tagebuch – Health Tracker" };

/** Die Mitte der üblichen Einschlafzeiten in Minuten ab Mitternacht. Fehlt der Schlaf, bleibt das Tagebuch trotzdem benutzbar. */
async function getBedtime(): Promise<number | null> {
  try {
    const usual = typicalTimes([...(await getPhaseNights()).values()]);
    // from und to zählen ab 18 Uhr.
    return usual && (Math.round((usual.from + usual.to) / 2) + 18 * 60) % (24 * 60);
  } catch (error) {
    console.error("Schlafenszeit nicht lesbar", error instanceof Error ? error.message : "");
    return null;
  }
}

export default async function DiaryPage({ searchParams }: PageProps<"/tagebuch">) {
  const { id } = await requirePerson();
  const wanted = Number((await searchParams).seite);
  const page = Number.isInteger(wanted) && wanted > 1 && wanted < 10_000 ? wanted : 1;
  const now = new Date();
  const [fields, entries, caffeine] = await Promise.all([getFields(), getEntries(page), page === 1 ? getCaffeine(now) : null]);
  const bedtime = caffeine && (await getBedtime());
  const course = caffeine && courseOf(caffeine.drinks, now.getTime(), caffeine.timeZone, bedtime);
  const shown = entries.slice(0, PAGE);
  return (
    <Page title="Tagebuch" back={{ href: "/eintragen", name: "Eintragen" }} intro="Jeder Eintrag ist ein Tropfen. Farbe für Stimmung, Größe für Energie, Wellen für Stress. Nichts ist Pflicht.">
      <EntryForm fields={fields} owner={id} others={shown.map(({ id, mood, energy, stress }) => ({ id, mood, energy, stress }))} />
      {course && <CaffeineCourse course={course} timeZone={caffeine.timeZone} bedtimeKnown={bedtime !== null} />}
      <div id="eintraege">
        <Section title="Letzte Einträge">
          <EntryList entries={shown} fields={fields} now={now} />
          <EntryPages page={page} more={entries.length > PAGE} />
        </Section>
      </div>
      <Actions>
        <ButtonLink href="/tagebuch/felder">Eigene Felder</ButtonLink>
        <ButtonLink href="/konto">Zum Konto</ButtonLink>
      </Actions>
    </Page>
  );
}
