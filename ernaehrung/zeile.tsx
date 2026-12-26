import { type ComponentProps, type ReactNode, useId } from "react";
import styles from "./ernaehrung.module.css";

/** Eine Zeile einer Karte: Name links, kurzes Zahlenfeld rechts, darunter der Fehler. */
export function NumberLine({ label, error, children, ...input }: Omit<ComponentProps<"input">, "children"> & { label: ReactNode; error?: string; children?: ReactNode }) {
  const id = useId();
  return (
    <div className={styles.line}>
      <label htmlFor={id}>{label}</label>
      <div>
        <input {...input} id={id} autoComplete="off" aria-invalid={error ? true : undefined} aria-describedby={error && `${id}e`} />
        {children}
      </div>
      {error && <p id={`${id}e`} role="alert">{error}</p>}
    </div>
  );
}
