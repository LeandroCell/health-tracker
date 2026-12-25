import { localDay } from "../diagramme/zeitraum";
import { explain } from "../konto/fehler";
import { Notice } from "../ui/bausteine";
import { Checklist } from "./abhaken";
import { getHabits } from "./daten";

/** Lädt für „Heute“. Eine Störung hier darf den Rest der Seite nicht mitreißen. */
export const loadHabits = () => getHabits().catch((error: unknown) => explain("Gewohnheiten", error));

/** Der Abschnitt „Heute abhaken“. Ohne laufende Gewohnheit steht dort nichts. */
export async function TodayHabits({ loading }: { loading: ReturnType<typeof loadHabits> }) {
  const habits = await loading;
  if ("error" in habits) return <Notice tone="low">Deine Gewohnheiten lassen sich gerade nicht laden.</Notice>;
  if (habits.every(({ archived }) => archived)) return null;
  return <Checklist habits={habits} today={localDay(new Date(), "Europe/Berlin")} />;
}
