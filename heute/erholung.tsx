import { Icon } from "../ui/symbole";
import { Form, type Look } from "./form";
import styles from "./heute.module.css";
import { type Judged, NEEDED, type Recovery as State, pullOf, rated } from "./rechnen";
import { changeText, headline, names } from "./texte";

export const icons = { sleep: "moon", pulse: "heart", hrv: "pulse", steps: "steps" } as const;
const words = { good: "Gut", normal: "Normal", low: "Niedrig" } as const;

/** Was in der Form steht, ihre Farbe und der kleine Satz unter dem Grund. */
function describe(state: State, used: number): { word: string; detail: string; look: Look; hint: string } {
  switch (state.state) {
    case "rated":
      return { word: words[state.level], detail: `aus ${used} Werten`, look: state.level, hint: "Der feine Kreis ist dein Schnitt. Nach außen heißt besser, nach innen schlechter." };
    case "collecting":
      return { word: String(state.days), detail: `von ${NEEDED} Tagen`, look: "normal", hint: "Verglichen werden Schlaf, Ruhepuls und HRV. Zwei davon reichen." };
    case "tooFew":
      return { word: "Offen", detail: "zu wenige Werte", look: "open", hint: "Verglichen wird ab zwei Werten." };
    case "old":
      return { word: "Offen", detail: "keine neuen Werte", look: "open", hint: "Sobald neue Werte ankommen, ist die Erholung wieder da." };
  }
}

/** Die Erholung als Form, mit dem Grund darunter. `null` heißt: Es gibt noch gar keine Werte. */
export function Recovery({ judged, today }: { judged: Judged | null; today: string }) {
  const state: State = judged?.recovery ?? { state: "collecting", days: 0 };
  const isRated = state.state === "rated";
  const pulls = rated.map((name) => (judged && isRated ? pullOf(name, judged[name]) : 0));
  const [sleep, pulse, hrv] = pulls as [number, number, number];
  const { word, detail, look, hint } = describe(state, judged ? rated.filter((name) => judged[name].value !== null && judged[name].usual).length : 0);
  // Zieht sich die Form oben zusammen, rückt die Schrift nach unten, und umgekehrt.
  const shift = Math.round(6 * Math.min(0, hrv) - 18 * Math.min(0, sleep + pulse));

  return (
    <section className={styles.recovery} aria-labelledby="erholung" data-look={look}>
      <div className={styles.wash} aria-hidden="true" />
      <div className={styles.stage}>
        <div className={styles.core} style={{ "--shift": `${shift}px` } as React.CSSProperties}>
          <Form look={look} sleep={sleep} pulse={pulse} hrv={hrv} bpm={judged?.pulse.value ?? null} shift={shift} still={look === "open"} small={state.state === "collecting"} />
          <svg className={styles.compare} viewBox="0 0 390 390" aria-hidden="true">
            {state.state === "collecting"
              ? Array.from({ length: NEEDED }, (_, index) => (
                <circle key={index} className={styles.day} data-done={index < state.days || undefined} cx="195" cy="195" r="150" pathLength="140" transform={`rotate(${(index * 360) / NEEDED - 85} 195 195)`} />
              ))
              : <circle cx="195" cy="195" r="119.6" />}
          </svg>
          <div className={styles.word}>
            <h2 id="erholung">Erholung</h2>
            <p data-long={word.length > 4 || undefined}>{word}</p>
            <p>{detail}</p>
          </div>
        </div>
      </div>
      {judged && isRated && rated.map((name) => (
        <p key={name} className={styles.influence} data-metric={name}>
          <span><Icon name={icons[name]} />{names[name]}</span>
          <strong>{changeText(name, judged[name]) ?? (judged[name].value === null ? "Kein Wert" : "Noch zu neu")}</strong>
        </p>
      ))}
      <p className={styles.reason}>{judged ? headline(judged, today) : "Noch keine Werte. Nach 14 Tagen kennt die App deinen Schnitt."}</p>
      <p className={styles.hint}>{hint}</p>
    </section>
  );
}
