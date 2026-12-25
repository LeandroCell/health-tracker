import type { ReactNode } from "react";
import { localDay } from "../diagramme/zeitraum";
import { Loading, Skeleton } from "../ui/bausteine";
import { Recovery } from "./erholung";
import { Hint } from "./hinweis";
import { Metrics } from "./karten";
import { judge } from "./rechnen";
import { getValues } from "./werte";

/** Erholung und Werte des neuesten Tags. Was dazwischen gehört, kommt als `children`. */
export async function Overview({ children }: { children?: ReactNode }) {
  const today = localDay(new Date(), "Europe/Berlin");
  const judged = judge(await getValues(), today);
  return (
    <>
      <Recovery judged={judged} today={today} />
      {judged && <Hint judged={judged} today={today} />}
      {children}
      {judged && <Metrics judged={judged} today={today} />}
    </>
  );
}

export const OverviewLoading = () => <Loading><Skeleton height={440} /></Loading>;
