import { getOverview } from "../konto/uebersicht";
import { getWatch } from "../konto/uhr";
import { ButtonLink, Empty, List, Row } from "../ui/bausteine";

/** Zeigt, ob der Kurzbefehl arbeitet. Alle Übertragungen stehen unter „Konto“. */
export async function LastTransfer() {
  const last = (await getOverview()).transfers[0];
  if (!last && (await getWatch()) === "garmin") {
    return (
      <Empty icon="sync" title="Garmin ist noch nicht verbunden" action={<ButtonLink look="primary" href="/eintragen">Zu Eintragen</ButtonLink>}>
        Bis dahin kannst du unter „Eintragen“ schon loslegen.
      </Empty>
    );
  }
  if (!last) {
    return (
      <Empty icon="sync" title="Noch nichts angekommen" action={<ButtonLink look="primary" href="/konto">Schlüssel erstellen</ButtonLink>}>
        Der Kurzbefehl auf dem iPhone schickt deine Werte. Dafür braucht er einen Schlüssel aus deinem Konto.
      </Empty>
    );
  }
  const amount = `${last.accepted} ${last.accepted === 1 ? "Wert" : "Werte"}${last.rejected > 0 ? `, ${last.rejected} abgelehnt` : ""}`;
  return (
    <List>
      <Row name="Zuletzt angekommen" detail={last.received} value={amount} badge={{ icon: last.rejected > 0 ? "warning" : "sync", color: last.rejected > 0 ? "#b25e00" : "#1a7f44" }} />
    </List>
  );
}
