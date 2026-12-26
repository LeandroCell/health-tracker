/** Was sich freigeben lässt, mit dem Namen in der App. Dieselbe Liste prüft die Datenbank. Warum das Gewicht fehlt, steht in der SQL-Datei. */
export const shareable = {
  steps: "Schritte",
  sleep_minutes: "Schlafdauer",
  resting_hr: "Ruhepuls",
  hrv_sdnn: "HRV der Apple Watch",
  hrv_garmin: "HRV der Garmin-Uhr",
} as const;
export type Shareable = keyof typeof shareable;
export const isShareable = (value: unknown): value is Shareable => typeof value === "string" && Object.hasOwn(shareable, value);
