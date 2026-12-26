import Link from "next/link";
import { Fragment } from "react";
import { Icon } from "../ui/symbole";
import { type Entry, type Field, describeEntry } from "./eintrag";
import { Mark } from "./marke";
import styles from "./seite.module.css";
import { localTime } from "./zeit";

/** Tag und Uhrzeit dort, wo der Eintrag entstand. */
function when({ occurred_at, time_zone: timeZone }: Entry, now: Date) {
  const at = new Date(occurred_at);
  const [day, time] = localTime(at, timeZone).split("T") as [string, string];
  const [today] = localTime(now, timeZone).split("T") as [string];
  const ago = (Date.parse(today) - Date.parse(day)) / 86_400_000;
  const name = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }), timeZone }).format(at);
  return { day, time, name: ago === 0 ? "Heute" : ago === 1 ? "Gestern" : name, full: new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone }).format(at) };
}

export function EntryList({ entries, fields, now }: { entries: Entry[]; fields: Field[]; now: Date }) {
  if (entries.length === 0) return <p className={styles.none}>Noch kein Eintrag. Mit dem ersten leuchtet hier ein Tropfen.</p>;
  const rows = entries.map((entry) => ({ entry, ...when(entry, now) }));
  return (
    <ul role="list" className={styles.list} aria-label="Letzte Einträge">
      {rows.map(({ entry, day, time, name, full }, index) => (
        <li key={entry.id}>
          {rows[index - 1]?.day !== day && <h3>{name}</h3>}
          <div className={styles.entry}>
            <Mark mood={entry.mood} energy={entry.energy} stress={entry.stress} />
            <div>
              <p className={styles.time}><time dateTime={entry.occurred_at}>{time}</time></p>
              <p className={styles.facts}>{describeEntry(entry, fields).map((part, index) => <Fragment key={index}><span>{part}</span> </Fragment>)}</p>
              {entry.note && <p className={styles.note}>{entry.note}</p>}
            </div>
            <Link href={`/tagebuch/${entry.id}`} aria-label={`Eintrag vom ${full} ändern`}><Icon name="pen" /></Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Am Ende bleibt der Link stehen und führt zur selben Seite. Verschwände er, ginge der Tastatur die Stelle verloren. */
export function EntryPages({ page, more }: { page: number; more: boolean }) {
  if (page === 1 && !more) return null;
  const link = (name: string, target: number, possible: boolean) => (
    <Link href={`/tagebuch?seite=${possible ? target : page}#eintraege`} aria-disabled={possible ? undefined : true}>{name}</Link>
  );
  return (
    <nav className={styles.pages} aria-label="Weitere Einträge">
      {link("Neuere", page - 1, page > 1)}
      {link("Ältere", page + 1, more)}
    </nav>
  );
}
