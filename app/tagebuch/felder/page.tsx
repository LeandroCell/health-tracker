import type { Metadata } from "next";
import { requirePerson } from "../../../konto/sitzung";
import { getFields } from "../../../tagebuch/daten";
import { Fields } from "../../../tagebuch/felder";
import { Page } from "../../../ui/bausteine";

export const metadata: Metadata = { title: "Eigene Felder – Health Tracker" };

export default async function FieldsPage() {
  await requirePerson();
  const fields = await getFields();
  return (
    <Page title="Eigene Felder" back={{ href: "/tagebuch", name: "Tagebuch" }} intro="Zum Beispiel „Sauna“ oder „Bildschirmzeit in Stunden“. Sie erscheinen im Tagebuch unter Alkohol.">
      <Fields fields={fields.filter(({ archived }) => !archived)} />
    </Page>
  );
}
