import { localTime, toInstant } from "../tagebuch/zeit";
import { parseBarcode } from "./barcode";
import { type Nutrients, cleanText } from "./naehrwerte";

/** Zeile aus grundlebensmittel.json: Code, Name, kcal, Fett, gesättigte Fettsäuren, Kohlenhydrate, Zucker, Ballaststoffe, Eiweiß, Salz, je 100 g. */
export type BaseRow = [string, string, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null];
export type BaseFood = { code: string; name: string; nutrients: Nutrients };

export const toBaseFood = ([code, name, kcal, fat, saturatedFat, carbohydrates, sugars, fiber, protein, salt]: BaseRow): BaseFood =>
  ({ code, name, nutrients: { kcal, fat, saturatedFat, carbohydrates, sugars, fiber, protein, salt } });

const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss");
const words = (text: string) => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

export type Index = { row: BaseRow; words: string[]; joined: string }[];

/** Einmal beim Laden. `joined` hat keine Lücken, damit „Haferflocken“ auch „Hafer Flocken“ findet. */
export const prepare = (rows: BaseRow[]): Index => rows.map((row) => {
  const parts = words(row[1]);
  return { row, words: parts, joined: parts.join("") };
});

/** Ein Muster, das genau einen falschen, fehlenden oder überzähligen Buchstaben erlaubt. `word` enthält nur Buchstaben und Ziffern. */
const nearly = (word: string) => new RegExp(Array.from({ length: word.length - 1 }, (_, i) => `${word.slice(0, i + 1)}.?${word.slice(i + 1)}|${word.slice(0, i + 1)}.?${word.slice(i + 2)}`).join("|"));

const MOST = 12;

/** Wer nur „Hähnchen“ oder „Reis“ tippt, meint selten Magen oder Mehl. Solche Treffer stehen hinten, außer das Wort ist gesucht. */
const RARE = ["herz", "leber", "magen", "innereien", "niere", "nieren", "hirn", "zunge", "lunge", "milz", "bries", "blut", "haut", "hals", "schwanz", "fett", "schmalz", "talg", "mehl", "starke", "kleie", "keime", "pulver", "trockenpulver", "getrocknet", "konserve", "konzentrat", "ersatz", "sauglinge", "sauglingsnahrung"];

/** Alltagswörter, die in der amtlichen Liste anders heißen: was damit meistens gemeint ist, in dieser Reihenfolge. */
export const MEANT: Record<string, string[]> = {
  milch: ["M111300", "M111200", "M113300"],
  ei: ["E111100", "E111132", "Y720143", "Y710142"],
  eier: ["E111100", "E111132", "Y720143", "Y710142"],
  brot: ["B271000", "B101000", "B221000", "B311000"],
  nudeln: ["E432032", "E432000", "E401032", "E401000"],
  pasta: ["E401032", "E401000", "E432032", "E432000"],
  spaghetti: ["E401032", "E401000"],
  kase: ["M402600", "M401600", "M304600", "M032100", "M012200"],
  joghurt: ["M141300", "M141200", "M141100", "M710100"],
  quark: ["M713100", "M713300", "M713500"],
  wurst: ["W140000", "W234000", "W211200", "Y021312"],
  reis: ["C352032", "C352000"],
  cola: ["N330000", "N340000"],
  bier: ["P163000", "P161000", "P150000"],
  brotchen: ["B511000", "B411000", "B521000"],
  toast: ["B314000", "B314072", "B111200"],
  pommes: ["X654042", "K130200"],
};

/** Passende Grundlebensmittel, die einfachsten zuerst. Erst wenn nichts genau passt, zählen Tippfehler mit. */
export function searchBase(index: Index, query: string): BaseFood[] {
  const wanted = words(query);
  const joined = wanted.join("");
  if (joined.length < 2) return [];
  let found = index.filter((item) => wanted.every((word) => item.joined.includes(word)));
  if (!found.length) {
    const tests = wanted.map((word) => (word.length < 5 ? { test: (text: string) => text.includes(word) } : nearly(word)));
    found = index.filter((item) => tests.every((one) => one.test(item.joined)));
  }
  const rank = (item: Index[number]) =>
    // Beginnt der Name mit genau diesen Wörtern, egal ob zusammen oder getrennt geschrieben, steht er vorn.
    item.joined === joined ? 0 : item.words.some((_, i) => item.words.slice(0, i + 1).join("") === joined) ? 1
      : item.joined.startsWith(joined) ? 2 : wanted.every((word) => item.words.includes(word)) ? 3 : wanted.every((word) => item.words.some((part) => part.startsWith(word))) ? 4 : 5;
  const meant = Object.hasOwn(MEANT, joined) ? MEANT[joined]! : [];
  const rare = (item: Index[number]) => Number(item.words.some((word) => RARE.some((one) => word === one || (one.length > 3 && word.endsWith(one))) && !wanted.some((one) => word.includes(one))));
  return [
    ...meant.flatMap((code) => index.find(({ row }) => row[0] === code) ?? []),
    ...found.filter(({ row }) => !meant.includes(row[0])).map((item) => ({ item, rank: rank(item), rare: rare(item) }))
      .sort((a, b) => a.rare - b.rare || a.rank - b.rank || a.item.joined.length - b.item.joined.length)
      .map(({ item }) => item),
  ].slice(0, MOST).map(({ row }) => toBaseFood(row));
}

/** Wo und wie genau: alle Wörter in Deutschland, alle Wörter weltweit, oder nur einzelne Wörter in Deutschland. */
export const SCOPES = ["germany", "world", "some"] as const;

/** Suchtext für Open Food Facts, oder null, wenn er zu kurz ist oder dasselbe wie „germany“ wäre. Zeichen und Wörter mit eigener Bedeutung in der Abfrage fallen weg. */
export function brandQuery(input: string, scope: (typeof SCOPES)[number] = "germany") {
  const parts = (input.slice(0, 80).match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !/^(and|or|not)$/i.test(word));
  const text = parts.join(" ");
  if (text.length < 3 || (scope === "some" && parts.length < 2)) return null;
  if (scope === "world") return text;
  return `${scope === "some" ? `(${parts.join(" OR ")})` : text} AND countries:"en:germany"`;
}

export type BrandHit = { code: string; name: string; brand: string | null } & Pick<Nutrients, "kcal" | "protein" | "fat" | "carbohydrates">;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const within = (value: unknown, max: number) => (typeof value === "number" && value >= 0 && value <= max ? value : null);

/** „xx:muster-baeckerei“ → „Muster Baeckerei“. */
function brandName(value: unknown) {
  const text = cleanText(Array.isArray(value) ? value[0] : value);
  return text && text.replace(/^[a-z]{2}:/, "").replaceAll("-", " ").replace(/(^|\s)\p{Ll}/gu, (letter) => letter.toUpperCase());
}

/** Treffer von Open Food Facts, die mit Kalorien zuerst. null heißt: Die Antwort hat eine andere Form als erwartet. */
export function toBrandHits(answer: unknown): BrandHit[] | null {
  if (!isRecord(answer) || !Array.isArray(answer.hits)) return null;
  const seen = new Set<string>();
  const hits = answer.hits.flatMap((hit: unknown): BrandHit[] => {
    if (!isRecord(hit) || typeof hit.code !== "string") return [];
    const parsed = parseBarcode(hit.code);
    const name = cleanText(hit.product_name);
    if ("error" in parsed || !name) return [];
    const brand = brandName(hit.brands);
    const values = isRecord(hit.nutriments) ? hit.nutriments : {};
    const kcal = within(values["energy-kcal_100g"], 900);
    const key = fold(`${name}|${brand}|${kcal}`);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ code: parsed.code, name, brand, kcal, protein: within(values.proteins_100g, 100), fat: within(values.fat_100g, 100), carbohydrates: within(values.carbohydrates_100g, 100) }];
  });
  return [...hits.filter(({ kcal }) => kcal !== null), ...hits.filter(({ kcal }) => kcal === null)];
}

/** Tageszeiten mit Name, Ende und der Uhrzeit für Nachgetragenes. */
export const DAY_PARTS = {
  morning: { name: "Morgen", until: "11:00", at: "08:00" },
  noon: { name: "Mittag", until: "15:00", at: "12:30" },
  afternoon: { name: "Nachmittag", until: "18:00", at: "16:00" },
  evening: { name: "Abend", until: "24:00", at: "19:30" },
} as const;
export type DayPart = keyof typeof DAY_PARTS;
export const isDayPart = (value: unknown): value is DayPart => typeof value === "string" && Object.hasOwn(DAY_PARTS, value);

/** `local` ist die Zeit am Ort, wie „2026-01-15T08:30“. */
export const dayPart = (local: string) => (Object.keys(DAY_PARTS) as DayPart[]).find((part) => local.slice(11, 16) < DAY_PARTS[part].until)!;

/** Ist es an `day` gerade diese Tageszeit, gilt jetzt, sonst ihre feste Uhrzeit. */
export function toInstantOf(part: DayPart, day: string, timeZone: string, now: Date) {
  const local = localTime(now, timeZone);
  return (local.slice(0, 10) === day && dayPart(local) === part ? now : toInstant(`${day}T${DAY_PARTS[part].at}`, timeZone)!).toISOString();
}
