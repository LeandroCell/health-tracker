"use client";

import { signOut } from "../konto/aktionen";
import { Button } from "../ui/bausteine";
import { currentSubscription } from "./geraet";

/** Meldet auch das Gerät ab. Sonst bekäme die nächste Person hier weiter die Erinnerungen der vorigen. */
export function SignOut({ className }: { className?: string }) {
  async function leave() {
    // Den Eintrag in der Datenbank löscht der Server, sobald der Anbieter das Gerät nicht mehr kennt.
    await currentSubscription().then((subscription) => subscription?.unsubscribe()).catch(() => {});
    await signOut();
  }
  return <form className={className} action={leave}><Button type="submit" look="danger">Abmelden</Button></form>;
}
