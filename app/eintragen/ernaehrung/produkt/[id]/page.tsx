import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFood } from "../../../../../ernaehrung/daten";
import { DeleteFood, FoodForm } from "../../../../../ernaehrung/produkt";
import { requirePerson } from "../../../../../konto/sitzung";
import { isId } from "../../../../../tagebuch/eintrag";
import { Page } from "../../../../../ui/bausteine";

export const metadata: Metadata = { title: "Produkt ändern – Health Tracker" };

export default async function FoodPage({ params }: PageProps<"/eintragen/ernaehrung/produkt/[id]">) {
  await requirePerson();
  const { id } = await params;
  if (!isId(id)) notFound();
  const food = await getFood(id);
  if (!food) notFound();
  return (
    <Page title="Produkt ändern" back={{ href: "/eintragen/ernaehrung", name: "Ernährung" }}>
      <FoodForm food={food} />
      <DeleteFood id={id} name={food.name} />
    </Page>
  );
}
