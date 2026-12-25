/** Prüfziffer nach GS1: von rechts abwechselnd mal 3 und mal 1. */
function checkDigit(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += Number(digits[digits.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

/**
 * EAN-8, UPC-A, EAN-13 oder GTIN-14, sonst eine Erklärung.
 * UPC-A und GTIN-14 mit führender 0 werden zu EAN-13, so hat jedes Produkt nur eine Nummer.
 */
export function parseBarcode(input: string): { code: string } | { error: string } {
  if (typeof input !== "string") return { error: "Tipp die Nummer unter dem Barcode ein." };
  const digits = input.replace(/[ \t\u00a0-]/g, "");
  if (!digits) return { error: "Tipp die Nummer unter dem Barcode ein." };
  if (!/^[0-9]+$/.test(digits)) return { error: "Die Nummer darf nur Ziffern enthalten." };
  if (![8, 12, 13, 14].includes(digits.length)) return { error: "Die Nummer hat 8, 12, 13 oder 14 Ziffern." };
  if (checkDigit(digits.slice(0, -1)) !== Number(digits.at(-1))) return { error: "Die Prüfziffer stimmt nicht. Sieh dir die Nummer noch einmal an." };
  if (digits.length === 12) return { code: `0${digits}` };
  if (digits.length === 14 && digits.startsWith("0")) return { code: digits.slice(1) };
  return { code: digits };
}
