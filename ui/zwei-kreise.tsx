import styles from "./zwei-kreise.module.css";

/** Das Zeichen der App als Erklärung: Gemeinsam ist nur, was jemand freigibt. */
export const SharedCircles = () => (
  <div className={styles.card}>
    <svg viewBox="0 0 320 150" aria-hidden="true">
      <circle className={styles.left} cx="122" cy="75" r="68" fill="#1b7d92" />
      <circle className={styles.right} cx="198" cy="75" r="68" fill="#5856d6" />
      <path className={styles.shared} d="M160 18.6a68 68 0 0 1 0 112.8a68 68 0 0 1 0-112.8z" />
    </svg>
    <ul role="list">
      <li><i style={{ background: "#1b7d92" }} />Nur für dich</li>
      <li><i className={styles.sharedKey} />Freigegeben</li>
      <li><i style={{ background: "#5856d6" }} />Nur für die andere Person</li>
    </ul>
    <p>Am Anfang ist nichts freigegeben. Was du nicht teilst, sieht auch später niemand sonst in der App.</p>
  </div>
);
