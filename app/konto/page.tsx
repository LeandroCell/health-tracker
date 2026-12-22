import type { Metadata } from "next";
import { SignOutForm } from "../../konto/formulare";
import styles from "../../konto/konto.module.css";
import { requirePerson } from "../../konto/sitzung";

export const metadata: Metadata = { title: "Konto – Health Tracker" };

export default async function AccountPage() {
  const { email } = await requirePerson();
  return (
    <main className={styles.page}>
      <h1>Konto</h1>
      <p>Angemeldet als {email}</p>
      <SignOutForm label="Abmelden" />
    </main>
  );
}
