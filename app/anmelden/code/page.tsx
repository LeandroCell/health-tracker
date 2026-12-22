import type { Metadata } from "next";
import { CodeForm, SignOutForm } from "../../../konto/formulare";
import styles from "../../../konto/konto.module.css";
import { requireStep } from "../../../konto/sitzung";

export const metadata: Metadata = { title: "Code eingeben – Health Tracker" };

export default async function CodePage() {
  await requireStep("needsCode");
  return (
    <main className={styles.page}>
      <h1>Code eingeben</h1>
      <p>Öffne deine Code-App und gib die sechs Ziffern für „Health Tracker“ ein.</p>
      <CodeForm />
      <SignOutForm label="Mit anderem Konto anmelden" />
    </main>
  );
}
