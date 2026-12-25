import { useId } from "react";
import styles from "./gewohnheiten.module.css";
import type { Progress } from "./rechnen";
import { unitText } from "./texte";

/** Vier Medaillen. Der Rand füllt sich mit der laufenden Serie, einmal Erreichtes bleibt gefüllt. */
export function Milestones({ progress: { unit, streak, best, milestones, next } }: { progress: Progress }) {
  const id = useId();
  return (
    <section className={styles.goal} aria-labelledby={id}>
      <div className={styles.goalHead}>
        <h3 id={id}>{next ? `Meilenstein: ${unitText(unit, next.at)}` : "Alle Meilensteine erreicht"}</h3>
        {next && <p>noch {unitText(unit, next.missing)}</p>}
      </div>
      <ol role="list" className={styles.medals}>
        {milestones.map(({ at, reached }) => (
          <li key={at} data-reached={reached || undefined} style={{ "--share": Math.min(1, streak / at) } as React.CSSProperties}>
            <span>{at}</span>
            <span className={styles.srOnly}> {unit === "day" ? "Tage" : "Wochen"}, {reached ? "erreicht" : "noch offen"}</span>
          </li>
        ))}
      </ol>
      <p>{best > streak ? `Serie: ${unitText(unit, streak)}, deine längste: ${unitText(unit, best)}` : `Serie: ${unitText(unit, streak)}`}</p>
    </section>
  );
}
