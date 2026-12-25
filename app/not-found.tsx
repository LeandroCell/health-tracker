import type { Metadata } from "next";
import { Actions, ButtonLink, Page } from "../ui/bausteine";

export const metadata: Metadata = { title: "Nicht gefunden – Health Tracker" };

export default function NotFound() {
  return (
    <Page title="Seite nicht gefunden" intro="Unter dieser Adresse liegt nichts. Vielleicht ist sie vertippt oder veraltet.">
      <Actions><ButtonLink look="primary" href="/">Zu Heute</ButtonLink></Actions>
    </Page>
  );
}
