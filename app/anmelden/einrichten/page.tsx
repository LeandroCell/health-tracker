import type { Metadata } from "next";
import { SetupForm, SignOutForm } from "../../../konto/formulare";
import styles from "../../../konto/konto.module.css";
import { requireStep } from "../../../konto/sitzung";

export const metadata: Metadata = { title: "Code-App einrichten – Health Tracker" };

export default async function SetupPage() {
  await requireStep("needsSetup");
  return (
    <main className={styles.page}>
      <h1>Code-App einrichten</h1>
      <p>Neben dem Passwort brauchst du beim Anmelden einen Code aus einer App auf deinem Handy. Auf dem iPhone kann das die App „Passwörter“.</p>
      <SetupForm />
      <SignOutForm label="Mit anderem Konto anmelden" />
    </main>
  );
}
