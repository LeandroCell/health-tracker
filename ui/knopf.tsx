"use client";

import type { ComponentProps } from "react";
import styles from "./bausteine.module.css";
import { Icon, type IconName } from "./symbole";

export type Look = "primary" | "secondary" | "danger" | "plain";

/** Höchstens ein Knopf pro Seite ist `primary`. Während `pending` bleibt der Fokus erhalten, deshalb kein `disabled`. */
export function Button({ look = "secondary", icon, pending, children, onClick, ...rest }: ComponentProps<"button"> & { look?: Look; icon?: IconName; pending?: boolean }) {
  return (
    <button type="button" {...rest} className={styles.button} data-look={look} aria-disabled={pending || rest["aria-disabled"]} onClick={pending ? (event) => event.preventDefault() : onClick}>
      {pending ? <span className={styles.spinner} /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
