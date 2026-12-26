"use client";

import { Choices } from "../ui/auswahl";
import { Sheet } from "../ui/blatt";
import { useRemembered } from "./gemerkt";
import styles from "./training.module.css";
import { durations, parseDays, parseMinutes, usualDays, weekdays } from "./woche";
import { type Goal, goals, parseGoal } from "./ziel";

/** Ziel, Trainingstage und Dauer. Liegen auf dem Gerät, bis es Tabellen dafür gibt. */
export function useSetup(person: string) {
  const [goal, setGoal] = useRemembered("ziel", person, parseGoal);
  const [days, setDays] = useRemembered("tage", person, parseDays);
  const [minutes, setMinutes] = useRemembered("dauer", person, parseMinutes);
  return { goal: goal ?? "build", days: days ?? usualDays, minutes: minutes ?? null, setGoal, setDays, setMinutes };
}

const short = (day: number) => weekdays[day]!.slice(0, 2);
const PLAN = 0;

export function Setup({ goal, days, minutes, setGoal, setDays, setMinutes }: ReturnType<typeof useSetup>) {
  const toggle = (day: number) => {
    const next = days.includes(day) ? days.filter((other) => other !== day) : [...days, day].sort();
    // Ein Tag bleibt immer übrig.
    if (next.length) setDays(next);
  };
  return (
    <div className={styles.setup}>
      <p><strong>{goals[goal].name}</strong><span>{days.length === 7 ? "Jeden Tag" : days.map(short).join(", ")}, {minutes ? `${minutes} Minuten` : "volle Länge"}</span></p>
      <Sheet label="Anpassen" title="Dein Training">
        <div className={styles.setupForm}>
          <div>
            <Choices legend="Dein Ziel" name="ziel" options={(Object.keys(goals) as Goal[]).map((key) => ({ value: key, label: goals[key].name }))} chosen={goal} onChoose={setGoal} />
            <p>{goals[goal].about}</p>
          </div>
          <fieldset className={styles.pick}>
            <legend>An welchen Tagen?</legend>
            <div>
              {weekdays.map((name, day) => (
                <label key={name}><input type="checkbox" aria-label={name} checked={days.includes(day)} onChange={() => toggle(day)} />{short(day)}</label>
              ))}
            </div>
            <p aria-live="polite">{days.length <= 2 ? "Jedes Training ist für den ganzen Körper." : days.length === 4 ? "Zu jedem Tag gehört ein fester Teil des Plans." : "Der Plan läuft reihum weiter, auch in die nächste Woche."}</p>
          </fieldset>
          <div className={styles.length}>
            <Choices legend="Wie lange?" name="dauer" options={[{ value: PLAN, label: "Volle Länge" }, ...durations.map((value) => ({ value, label: `${value} Min.` }))]} chosen={minutes ?? PLAN} onChoose={(value) => setMinutes(value === PLAN ? null : value)} />
            <p>Kürzer heißt weniger Sätze und Übungen, länger heißt mehr Sätze. Die wichtigsten Übungen bleiben.</p>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
