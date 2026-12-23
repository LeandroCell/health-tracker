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
