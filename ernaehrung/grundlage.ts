import "server-only";
import rows from "./grundlebensmittel.json";
import { type BaseFood, type BaseRow, toBaseFood } from "./suchen";

/** Aus dem Bundeslebensmittelschlüssel, siehe grundlebensmittel.py. */
export const baseRows = rows as BaseRow[];

export function getBaseFood(code: string): BaseFood | undefined {
  const row = baseRows.find((item) => item[0] === code);
  return row && toBaseFood(row);
}
