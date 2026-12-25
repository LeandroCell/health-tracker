import Link from "next/link";
import konto from "../konto/konto.module.css";
import { type Entry, type Field, describeEntry } from "./eintrag";
import styles from "./tagebuch.module.css";

/** Uhrzeit dort, wo der Eintrag entstand. */
const time = ({ occurred_at, time_zone }: Entry) => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: time_zone }).format(new Date(occurred_at));

export function EntryList({ entries, fields }: { entries: Entry[]; fields: Field[] }) {
  if (entries.length === 0) return <p>Noch kein Eintrag.</p>;
  return (
    <ul role="list" className={konto.list} aria-label="Letzte Einträge">
      {entries.map((entry) => (
        <li key={entry.id}>
          <div>
            <span className={konto.detail}>{time(entry)}</span>
            {describeEntry(entry, fields).map((part) => <span key={part}>{part}</span>)}
            {entry.note && <span className={styles.entryNote}>{entry.note}</span>}
          </div>
          <Link className={styles.edit} href={`/tagebuch/${entry.id}`} aria-label={`Eintrag vom ${time(entry)} ändern`}>Ändern</Link>
        </li>
      ))}
    </ul>
  );
}

/** Am Ende bleibt der Link stehen und führt zur selben Seite. Verschwände er, ginge der Tastatur die Stelle verloren. */
export function EntryPages({ page, more }: { page: number; more: boolean }) {
  if (page === 1 && !more) return null;
  const link = (name: string, target: number, possible: boolean) => (
    <Link className={styles.edit} href={`/tagebuch?seite=${possible ? target : page}#eintraege`} aria-disabled={possible ? undefined : true}>{name}</Link>
  );
  return (
    <nav className={styles.pages} aria-label="Weitere Einträge">
      {link("Neuere", page - 1, page > 1)}
      {link("Ältere", page + 1, more)}
    </nav>
  );
}
