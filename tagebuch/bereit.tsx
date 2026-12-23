"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import styles from "./tagebuch.module.css";

const never = () => () => {};

/** Sperrt Felder, bis die Seite fertig geladen ist. Vorher Getipptes würde React verwerfen. */
export function WhenReady({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return <fieldset className={styles.fields} disabled={!ready}>{children}</fieldset>;
}
