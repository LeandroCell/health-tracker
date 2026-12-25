import styles from "./auswahl.module.css";

/** Wenige Möglichkeiten, von denen eine gilt. Ohne `chosen` ist noch nichts gewählt. */
export function Choices<Value extends string | number>({ legend, name, options, chosen, onChoose }: {
  legend: string; name: string; options: { value: Value; label: string }[]; chosen?: Value; onChoose: (value: Value) => void;
}) {
  return (
    <fieldset className={styles.choices}>
      <legend>{legend}</legend>
      <div>
        {options.map(({ value, label }) => (
          <label key={value}><input type="radio" name={name} checked={value === chosen} onChange={() => onChoose(value)} />{label}</label>
        ))}
      </div>
    </fieldset>
  );
}
