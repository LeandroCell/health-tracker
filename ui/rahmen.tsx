"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { activeArea, areas } from "./bereiche";
import styles from "./rahmen.module.css";
import { Icon, Mark } from "./symbole";

function subscribe(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}
const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

/** Navigation um alle Seiten. Auf schmalen Bildschirmen schwebt sie unten, auf breiten oben. */
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const online = useOnline();
  const current = areas.findIndex((area) => area === activeArea(path));
  // Die Markierung wandert sofort beim Antippen, nicht erst mit der Antwort des Servers.
  const [chosen, setChosen] = useState<number>();
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setChosen(undefined);
  }
  const marked = chosen ?? current;

  useEffect(() => {
    // Beim Entwickeln stört ein Service Worker nur.
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
    // Safari holt eine verlassene Seite beim Zurückgehen samt alter Markierung hervor.
    const forget = () => setChosen(undefined);
    window.addEventListener("pageshow", forget);
    return () => window.removeEventListener("pageshow", forget);
  }, []);

  const signedOut = path === "/anmelden";
  return (
    <>
      {!signedOut && (
        <>
          <a className={styles.skip} href="#inhalt">Zum Inhalt</a>
          <header className={styles.header}>
            <Link className={styles.brand} href="/" aria-label="Health Tracker"><Mark /></Link>
            <nav className={styles.nav} aria-label="Bereiche" style={{ "--index": Math.max(marked, 0) } as React.CSSProperties} data-none={marked < 0 || undefined}>
              {areas.map(({ name, href, icon }, index) => (
                <Link
                  key={href}
                  href={href}
                  // Bereiche ohne eigene Werte liegen schon bereit und öffnen sofort. „Heute“ soll immer frisch sein.
                  prefetch={href === "/" ? undefined : true}
                  aria-current={index === current ? "page" : undefined}
                  data-marked={index === marked || undefined}
                  onClick={(event) => !(event.metaKey || event.ctrlKey || event.shiftKey) && setChosen(index)}
                >
                  <Icon name={icon} /><span>{name}</span>
                </Link>
              ))}
            </nav>
            <Link className={styles.account} href="/konto" aria-label="Konto" aria-current={path === "/konto" ? "page" : undefined}><Icon name="person" /></Link>
          </header>
        </>
      )}
      <div id="inhalt" tabIndex={-1} className={signedOut ? undefined : styles.content}>
        {!signedOut && <div role="status" className={styles.offline}>{!online && <><Icon name="offline" />Keine Internetverbindung. Du siehst den letzten Stand.</>}</div>}
        {children}
      </div>
    </>
  );
}
