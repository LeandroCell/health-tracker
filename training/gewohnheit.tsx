"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { saveHabit } from "../gewohnheiten/aktionen";
import { TRAINING } from "../gewohnheiten/eingabe";
import { send } from "../gewohnheiten/haken";
import { Button, Card, Notice, Section } from "../ui/bausteine";
import styles from "./training.module.css";

/** Training als Gewohnheit: mit einem Tipp angelegt, danach hakt sie sich selbst ab. */
export function TrainingHabit({ names }: { names: string[] }) {
  const [id] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const add = () => start(async () => setProblem(await send(() => saveHabit({ id, name: "Training", symbol: TRAINING, goal: 4 }, true))));
  return (
    <Section title="Als Gewohnheit">
      <Card>
        {names.length
          ? <p>{names.map((name) => `„${name}“`).join(" und ")} hakt sich nach jedem Training selbst ab. <Link href="/eintragen/gewohnheiten">Zu den Gewohnheiten</Link></p>
          : <><p>Mach Training zur Gewohnheit, viermal pro Woche. Sie hakt sich selbst ab, sobald du hier trainierst.</p><div className={styles.add}><Button icon="plus" pending={pending} onClick={add}>Gewohnheit anlegen</Button></div></>}
      </Card>
      {problem && !pending && <Notice tone="bad">{problem}</Notice>}
    </Section>
  );
}
