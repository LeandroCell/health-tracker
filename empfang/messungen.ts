import { isTimeZone, nightsOf, type SleepSegment } from "./pruefen";

/** Eine Messung, wie Health sie kennt. Zahlen und Phasennamen stehen in der Sprache des iPhones da. */
export type Sample = { start: string; end: string; value: string; unit: string; source: string };
export type Samples = { type: string; day: string; timeZone: string; samples: Sample[] };

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/;
const isTime = (text: string) => TIME.test(text) && !text.startsWith("0") && !Number.isNaN(Date.parse(text));
const isDay = (text: string) => /^[1-9]\d{3}-\d\d-\d\d$/.test(text) && new Date(`${text}T00:00:00Z`).toJSON()?.slice(0, 10) === text;

/**
 * Liest, was der Kurzbefehl auf `read` schickt: Kopfzeilen, eine Leerzeile, dann die Messungen.
 * Reiner Text statt JSON, weil Kurzbefehle Anführungszeichen in Gerätenamen nicht maskieren.
 * Der Fehlertext nennt nur die Stelle, nie den Inhalt.
 */
export function parseSamples(text: string): { data: Samples } | { error: string } {
  const wrong = (place: string) => ({ error: `Falsche Form an Stelle „${place}“.` });
  const [head = "", ...rest] = text.replaceAll("\r\n", "\n").split("\n\n");
  const fields = new Map(head.split("\n").map((line) => {
    const at = line.indexOf(": ");
    return [line.slice(0, at), line.slice(at + 2).trim()] as const;
  }));
  const [type = "", day = "", timeZone = "", as] = ["type", "day", "timeZone", "as"].map((name) => fields.get(name));
  if (!type || type.length > 100) return wrong("type");
  if (!isDay(day)) return wrong("day");
  if (!isTimeZone(timeZone)) return wrong("timeZone");
  if (as !== "rows" && as !== "columns") return wrong("as");

  const body = rest.join("\n\n");
  let rows: string[][];
  if (as === "rows") {
    rows = body.split("\n").filter((line) => line.trim()).map((line) => line.split("\t"));
  } else {
    // Fünf Spalten untereinander, jede nach einer Zeile „---“.
    const columns = body.trim() ? `\n${body.trim()}`.split("\n---\n").slice(1).map((column) => column.split("\n")) : [];
    if (columns.length && (columns.length !== 5 || columns.some(({ length }) => length !== columns[0]!.length))) return wrong("columns");
    rows = (columns[0] ?? []).map((_, index) => columns.map((column) => column[index]!));
  }
  const broken = rows.findIndex((row) => row.length !== 5 || !isTime(row[0]!) || !isTime(row[1]!));
  if (broken >= 0) return wrong(`${broken + 1}. Messung`);
  return { data: { type, day, timeZone, samples: rows.map(([start, end, value, unit, source]) => ({ start: start!, end: end!, value: value!.trim(), unit: unit!, source: source! })) } };
}

/** Schlafphase zum Namen auf deutschen und englischen iPhones. „Im Bett“ ist keine Phase. Unbekannte Namen zählen als Schlaf, wie bisher. */
function phaseOf(name: string): SleepSegment["phase"] | null {
  if (/bett|bed/i.test(name)) return null;
  if (/wach|awake/i.test(name)) return "awake";
  if (/kern|core/i.test(name)) return "core";
  if (/tief|deep/i.test(name)) return "deep";
  if (/rem/i.test(name)) return "rem";
  return "unspecified";
}

/** Phasen der verlangten Nacht. Andere Nächte sind in der Suche des iPhones oft nur zur Hälfte dabei und fallen weg. */
export function sleepOf({ day, timeZone, samples }: Samples): SleepSegment[] {
  const segments = samples.flatMap(({ start, end, value }) => {
    const phase = phaseOf(value);
    return phase && Date.parse(end) > Date.parse(start) ? [{ start, end, phase }] : [];
  });
  const nights = nightsOf(segments, timeZone);
  return segments.filter((_, index) => nights[index] === day);
}
