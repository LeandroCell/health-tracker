import { isTimeZone, localTime, toInstant } from "./zeit";

export type Field = { id: string; name: string; type: "number" | "boolean"; archived: boolean };

export type Values = {
  mood: number | null;
  energy: number | null;
  stress: number | null;
  caffeine_mg: number | null;
  alcohol_drinks: number | null;
  breathing_minutes: number | null;
  meditation_minutes: number | null;
  note: string | null;
  custom: Record<string, number | boolean>;
};
/** Eine Zeile der Tabelle `entries`. */
export type Entry = Values & { id: string; occurred_at: string; time_zone: string };

/** Was das Formular schickt. Zahlen kommen als getippter Text, damit nur parseEntry() sie deutet. */
export type Draft = {
  id: string;
  /** Uhrzeit aus dem Eingabefeld, null heißt jetzt. */
  local: string | null;
  /** Bisheriger Zeitpunkt beim Ändern. Er bleibt genau gleich, wenn niemand die Uhrzeit ändert. */
  before: string | null;
  timeZone: string;
  mood: number | null;
  energy: number | null;
  stress: number | null;
  caffeine: string;
  alcohol: string;
  breathing: string;
  meditation: string;
  note: string;
  custom: Record<string, string | boolean>;
};

export const scales = [
  { key: "mood", name: "Stimmung", words: ["sehr schlecht", "schlecht", "mittel", "gut", "sehr gut"] },
  { key: "energy", name: "Energie", words: ["sehr niedrig", "niedrig", "mittel", "hoch", "sehr hoch"] },
  { key: "stress", name: "Stress", words: ["sehr wenig", "wenig", "mittel", "viel", "sehr viel"] },
] as const;

export const MAX_FIELDS = 10;
export const MAX_NOTE = 2000;
export const MAX_NAME = 40;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Text ohne Ränder. Das Zeichen NUL kann Postgres nicht speichern. */
const clean = (value: unknown) => (typeof value === "string" ? value.replaceAll("\0", "").trim() : "");

/** Komma oder Punkt, höchstens zwei Stellen danach. „1.000“ ist mehrdeutig und deshalb ungültig. Leer ergibt null. */
function toNumber(value: unknown) {
  if (typeof value !== "string" && value !== undefined) return NaN;
  const text = clean(value).replace("−", "-");
  if (!text) return null;
  return /^-?\d{1,6}([.,]\d{1,2})?$/.test(text) ? Number(text.replace(",", ".")) : NaN;
}

/** Zählt ein Glas dazu oder weg, nie unter 0. Was keine Zahl ist, bleibt zum Berichtigen stehen. */
export function stepped(text: string, by: 1 | -1) {
  const number = toNumber(text);
  return Number.isNaN(number) ? text : String(Math.max(0, Math.round(((number ?? 0) + by) * 100) / 100)).replace(".", ",");
}

class Invalid extends Error {}

function numberIn(value: unknown, name: string, low: number, high: number, whole = false) {
  const number = toNumber(value);
  if (number === null) return null;
  if (number >= low && number <= high && (!whole || Number.isInteger(number))) return number;
  const range = (limit: number) => limit.toLocaleString("de-DE").replace("-", "−");
  throw new Invalid(`${name}: Gib eine ${whole ? "ganze " : ""}Zahl von ${range(low)} bis ${range(high)} ein.`);
}

function rating(value: unknown, name: string) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5) return value;
  throw new Invalid(`${name}: Wähl eine Stufe von 1 bis 5.`);
}

function instantOf({ local, before, timeZone }: Partial<Draft>, now: Date) {
  if (!isTimeZone(timeZone)) throw new Invalid("Die Zeitzone ist unbekannt.");
  if (local === null) return now;
  const old = typeof before === "string" ? new Date(before) : null;
  if (old && !Number.isNaN(old.getTime()) && localTime(old, timeZone) === local) return old;
  // Wer „26“ als Jahr tippt, schickt das Jahr 0026. Damit kann die Umrechnung nichts anfangen.
  if (typeof local === "string" && /^[01]\d{3}-/.test(local)) throw new Invalid("Der Zeitpunkt liegt zu weit zurück.");
  const instant = typeof local === "string" ? toInstant(local, timeZone) : null;
  if (!instant) throw new Invalid("Gib Datum und Uhrzeit vollständig ein.");
  // Fünf Minuten Spielraum, falls die Uhr des Geräts etwas vorgeht.
  if (instant.getTime() > now.getTime() + 5 * 60_000) throw new Invalid("Der Zeitpunkt liegt in der Zukunft.");
  if (instant.getUTCFullYear() < 2000) throw new Invalid("Der Zeitpunkt liegt zu weit zurück.");
  return instant;
}

function customValues(input: unknown, fields: Field[]) {
  const values: Values["custom"] = {};
  for (const [id, value] of Object.entries(input ?? {})) {
    if (value === "") continue;
    const field = fields.find((candidate) => candidate.id === id);
    if (!field) throw new Invalid("Ein eigenes Feld gibt es nicht mehr. Lade die Seite neu.");
    if (field.type === "number") {
      const number = numberIn(value, field.name, -999_999, 999_999);
      if (number !== null) values[id] = number;
    } else if (typeof value === "boolean") values[id] = value;
    else throw new Invalid(`${field.name}: Wähl Ja oder Nein.`);
  }
  return values;
}

/** Prüft, was der Browser schickt. Danach gelten die Werte als sauber. */
export function parseEntry(input: unknown, fields: Field[], now: Date): { error: string } | { entry: Entry } {
  const draft = (typeof input === "object" && input !== null ? input : {}) as Partial<Draft>;
  try {
    if (!isId(draft.id)) throw new Invalid("Lade die Seite neu und versuch es noch einmal.");
    const note = clean(draft.note);
    if ([...note].length > MAX_NOTE) throw new Invalid(`Die Notiz ist zu lang. Möglich sind ${MAX_NOTE} Zeichen.`);
    const values: Values = {
      mood: rating(draft.mood, "Stimmung"),
      energy: rating(draft.energy, "Energie"),
      stress: rating(draft.stress, "Stress"),
      caffeine_mg: numberIn(draft.caffeine, "Koffein", 0, 2000, true),
      alcohol_drinks: numberIn(draft.alcohol, "Alkohol", 0, 50),
      breathing_minutes: numberIn(draft.breathing, "Atemübung", 1, 240, true),
      meditation_minutes: numberIn(draft.meditation, "Meditation", 1, 240, true),
      note: note || null,
      custom: customValues(draft.custom, fields),
    };
    const { custom, ...rest } = values;
    if (Object.values(rest).every((value) => value === null) && Object.keys(custom).length === 0) throw new Invalid("Trag mindestens einen Wert ein.");
    return { entry: { id: draft.id, occurred_at: instantOf(draft, now).toISOString(), time_zone: draft.timeZone!, ...values } };
  } catch (error) {
    if (error instanceof Invalid) return { error: error.message };
    throw error;
  }
}

export function parseField(input: unknown): { error: string } | { field: Pick<Field, "id" | "name" | "type"> } {
  const { id, name, type } = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const text = clean(name).replace(/\s+/g, " ");
  if (!isId(id) || (type !== "number" && type !== "boolean")) return { error: "Lade die Seite neu und versuch es noch einmal." };
  if (!text) return { error: "Gib dem Feld einen Namen." };
  if ([...text].length > MAX_NAME) return { error: `Der Name ist zu lang. Möglich sind ${MAX_NAME} Zeichen.` };
  return { field: { id, name: text, type } };
}

export const minutesText = (minutes: number) => `${minutes} ${minutes === 1 ? "Minute" : "Minuten"}`;

const german = (value: number) => value.toLocaleString("de-DE", { useGrouping: false });

/** Kurzfassung für die Liste, ohne Notiz. Nicht Eingetragenes fehlt. */
export function describeEntry(entry: Values, fields: Field[]) {
  const parts = scales.flatMap(({ key, name, words }) => (entry[key] === null ? [] : [`${name} ${words[entry[key] - 1]}`]));
  if (entry.caffeine_mg !== null) parts.push(`Koffein ${entry.caffeine_mg} mg`);
  if (entry.alcohol_drinks !== null) parts.push(`Alkohol ${german(entry.alcohol_drinks)} ${entry.alcohol_drinks === 1 ? "Glas" : "Gläser"}`);
  if (entry.breathing_minutes !== null) parts.push(`Atemübung ${minutesText(entry.breathing_minutes)}`);
  if (entry.meditation_minutes !== null) parts.push(`Meditation ${minutesText(entry.meditation_minutes)}`);
  for (const { id, name } of fields) {
    const value = entry.custom[id];
    if (value !== undefined) parts.push(`${name} ${typeof value === "number" ? german(value) : value ? "ja" : "nein"}`);
  }
  return parts;
}
