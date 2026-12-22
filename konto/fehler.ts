import { unstable_rethrow } from "next/navigation";

export const FAILED = "Das hat nicht geklappt. Versuch es später noch einmal.";

/** Verständliche Meldung. Ins Protokoll kommt nur die Art des Fehlers. */
export function explain(topic: string, error: unknown) {
  unstable_rethrow(error); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
  console.error(`${topic}:`, (error as { code?: string }).code || (error as Error).name);
  return { error: FAILED };
}
