/** Uhrzeit an einem Ort als „2026-01-15T08:05“, so wie das Eingabefeld sie braucht. */
export function localTime(instant: Date, timeZone: string) {
  const format = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone });
  return format.format(instant).replace(" ", "T");
}

/**
 * Umkehrung von localTime(). In der doppelten Stunde im Herbst gilt die erste, in der fehlenden Stunde im
 * Frühjahr geht es eine Stunde später weiter. Kein gültiges Datum ergibt null.
 */
export function toInstant(local: string, timeZone: string) {
  const day = 24 * 60 * 60 * 1000;
  const asUtc = Date.parse(`${local}Z`);
  if (Number.isNaN(asUtc) || new Date(asUtc).toISOString().slice(0, 16) !== local) return null;
  // Abstand zu UTC am Tag davor und danach. Nur um eine Umstellung herum unterscheiden sie sich.
  const candidates = [-day, day].map((shift) => {
    const nearby = asUtc + shift;
    return new Date(asUtc - (Date.parse(`${localTime(new Date(nearby), timeZone)}Z`) - nearby));
  });
  return candidates.find((candidate) => localTime(candidate, timeZone) === local) ?? candidates[0]!;
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 64 || !/^[A-Za-z]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("de-DE", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
