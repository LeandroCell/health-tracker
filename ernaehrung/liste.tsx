import { Actions, ButtonLink, Empty, List, Row, Section } from "../ui/bausteine";
import type { FoodRow } from "./eigene";

const NEW_FOOD = "/eintragen/ernaehrung/produkt";

/** Die kcal stehen bei der Marke, so liest sie auch ein Screenreader mit dem Namen vor. */
const detail = ({ brand, kcal, unit }: FoodRow) =>
  [brand, kcal !== null && `${kcal.toLocaleString("de-DE", { maximumFractionDigits: 1 })} kcal je 100 ${unit}`].filter(Boolean).join(", ") || undefined;

export function OwnFoods({ foods }: { foods: FoodRow[] }) {
  const add = <ButtonLink href={NEW_FOOD} icon="plus">Produkt anlegen</ButtonLink>;
  return (
    <Section title="Eigene Produkte">
      {foods.length === 0
        ? <Empty icon="fork" title="Noch keine eigenen Produkte" action={add}>Fehlt ein Produkt bei Open Food Facts oder hat es keinen Barcode, leg es hier an.</Empty>
        : (
          <>
            <List label="Eigene Produkte">
              {foods.map((food) => <Row key={food.id} name={food.name} detail={detail(food)} href={`${NEW_FOOD}/${food.id}`} />)}
            </List>
            <Actions>{add}</Actions>
          </>
        )}
    </Section>
  );
}
