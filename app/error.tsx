"use client";

import styles from "../konto/konto.module.css";

/** Erscheint, wenn eine Seite nicht entstehen konnte, meist weil Supabase nicht antwortet. */
export default function ErrorPage() {
  return (
    <main className={styles.page}>
      <h1>Gerade nicht erreichbar</h1>
      <p>Das liegt nicht an dir, und deine Anmeldung bleibt bestehen. Versuch es in ein paar Minuten noch einmal.</p>
      <div className={styles.form}>
        <button className={styles.primary} onClick={() => window.location.reload()}>Noch einmal versuchen</button>
      </div>
    </main>
  );
}
