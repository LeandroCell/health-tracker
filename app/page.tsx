import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      {/* Zwei Kreise mit gemeinsamer Mitte: ein Tracker für zwei. */}
      <svg className={styles.mark} viewBox="0 0 88 56" aria-hidden="true">
        <circle cx="28" cy="28" r="28" fill="#30b0c7" />
        <circle cx="60" cy="28" r="28" fill="#5856d6" />
        <path d="M44 5.02a28 28 0 0 1 0 45.96a28 28 0 0 1 0-45.96z" fill="#ffffff" />
      </svg>
      <h1 className={styles.title}>Health Tracker</h1>
      <p className={styles.status}>Hier entsteht unser Tracker. Daten gibt es noch keine.</p>
    </main>
  );
}
