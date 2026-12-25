"use server";

import { requirePerson } from "../konto/sitzung";
import { parseBarcode } from "./barcode";
import type { Lookup } from "./naehrwerte";
import { fetchFood } from "./open-food-facts";

/** Sucht ein Produkt zum Barcode. Der Wert kommt aus dem Browser, deshalb die zweite Prüfung. */
export async function lookUp(input: string): Promise<Lookup | { kind: "invalid"; error: string }> {
  await requirePerson();
  const parsed = parseBarcode(input);
  if ("error" in parsed) return { kind: "invalid", error: parsed.error };
  return fetchFood(parsed.code);
}
