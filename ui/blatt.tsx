"use client";

import { type ReactNode, useId, useRef } from "react";
import styles from "./bausteine.module.css";
import { Button } from "./knopf";
import { Icon, type IconName } from "./symbole";

/** Knopf, der ein Blatt für eine kurze Aufgabe öffnet. Esc, „Schließen“ und Tippen daneben schließen es. */
export function Sheet({ label, icon, look, title, children }: { label: string; icon?: IconName; look?: "primary" | "secondary" | "plain"; title: string; children: ReactNode }) {
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button ref={opener} look={look} icon={icon} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{label}</Button>
      {/* Safari gibt einem angetippten Knopf keinen Fokus, deshalb setzen wir ihn beim Schließen selbst. */}
      <dialog ref={dialog} className={styles.sheet} aria-labelledby={id} onClose={() => opener.current?.focus()} onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}>
        <div className={styles.sheetBody}>
          <div className={styles.sheetHead}>
            <h2 id={id}>{title}</h2>
            <button type="button" className={styles.round} aria-label="Schließen" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
