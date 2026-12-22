import type { Metadata } from "next";
import { SignInForm } from "../../konto/formulare";
import styles from "../../konto/konto.module.css";
import { requireStep } from "../../konto/sitzung";

export const metadata: Metadata = { title: "Anmelden – Health Tracker" };

export default async function SignInPage() {
  await requireStep("signedOut");
  return (
    <main className={styles.page}>
      <h1>Anmelden</h1>
      <SignInForm />
    </main>
  );
}
