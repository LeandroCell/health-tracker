import type { Metadata } from "next";
import { requirePerson } from "../../konto/sitzung";
import { PAGE, getEntries, getFields } from "../../tagebuch/daten";
import { EntryForm } from "../../tagebuch/formular";
import { EntryList, EntryPages } from "../../tagebuch/liste";
import { Actions, ButtonLink, Page, Section } from "../../ui/bausteine";

export const metadata: Metadata = { title: "Tagebuch – Health Tracker" };

export default async function DiaryPage({ searchParams }: PageProps<"/tagebuch">) {
  const { id } = await requirePerson();
  const wanted = Number((await searchParams).seite);
  const page = Number.isInteger(wanted) && wanted > 1 && wanted < 10_000 ? wanted : 1;
  const [fields, entries] = await Promise.all([getFields(), getEntries(page)]);
  const shown = entries.slice(0, PAGE);
  return (
    <Page title="Tagebuch" back={{ href: "/eintragen", name: "Eintragen" }} intro="Jeder Eintrag ist ein Tropfen Tinte: Die Farbe zeigt deine Stimmung, die Größe deine Energie, die Wellen am Rand deinen Stress. Nichts ist Pflicht.">
      <EntryForm fields={fields} owner={id} others={shown.map(({ id, mood, energy, stress }) => ({ id, mood, energy, stress }))} />
      <div id="eintraege">
        <Section title="Letzte Einträge">
          <EntryList entries={shown} fields={fields} now={new Date()} />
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
