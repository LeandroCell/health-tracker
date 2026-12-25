import Link from "next/link";
import { type ComponentProps, type ReactNode, useId } from "react";
import styles from "./bausteine.module.css";
import { Button, type Look } from "./knopf";
import { Icon, type IconName } from "./symbole";

/** Kopf und Rand jeder Seite. `back` macht daraus eine Unterseite, `eyebrow` steht klein über dem Titel. */
export function Page({ title, eyebrow, intro, back, badge, children }: {
  title: string; eyebrow?: string; intro?: ReactNode; back?: { href: string; name: string }; badge?: { icon: IconName; color: string }; children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.toolbar}>
        {back && <Link className={styles.back} href={back.href} aria-label={`Zurück zu ${back.name}`}><Icon name="back" />{back.name}</Link>}
        {eyebrow && <p>{eyebrow}</p>}
      </div>
      {badge && <Badge {...badge} large />}
      <h1 className={styles.title}>{title}</h1>
      {intro && <p className={styles.intro}>{intro}</p>}
      {children}
    </main>
  );
}

export function Section({ title, footnote, children }: { title: string; footnote?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
      {footnote && <p className={styles.footnote}>{footnote}</p>}
    </section>
  );
}

/** Eine Aussage pro Karte. */
export const Card = ({ children }: { children: ReactNode }) => <div className={styles.card}>{children}</div>;

/** Farbiges Symbol. Es steht immer neben einem Namen und wird deshalb nicht vorgelesen. */
export const Badge = ({ icon, color, large }: { icon: IconName; color: string; large?: boolean }) => (
  <span className={styles.badge} style={{ "--badge": color } as React.CSSProperties} data-large={large || undefined}><Icon name={icon} /></span>
);

export const Tag = ({ children }: { children: ReactNode }) => <span className={styles.tag}>{children}</span>;

const ratings = { good: ["Gut", "up"], normal: ["Normal", "equal"], low: ["Niedrig", "down"] } as const;
export type Level = keyof typeof ratings;

/** Vergleich mit dem eigenen Schnitt. Das Wort steht immer dabei, die Farbe allein reicht nicht. */
export function Rating({ level }: { level: Level }) {
  const [word, icon] = ratings[level];
  return <span className={styles.rating} data-level={level}><Icon name={icon} />{word}</span>;
}

/**
 * Ein Messwert. Fehlt er, steht das da: nie als 0 und nie geschätzt.
 * `unavailable` nennt den Grund, wenn eine Uhr den Wert gar nicht liefert.
 */
export function ValueCard({ name, icon, value, unit, context, level, unavailable }: {
  name: string; icon?: IconName; value: string | null; unit?: string; context?: string; level?: Level; unavailable?: string;
}) {
  return (
    <div className={styles.card} role="group" aria-label={name}>
      <div className={styles.value}>
        <span className={styles.valueName}>{icon && <Icon name={icon} />}{name}</span>
        {value === null || unavailable
          ? <span className={styles.missing}>{unavailable ?? "Kein Wert"}</span>
          : <span className={styles.number}>{value}{unit && <small>{unit}</small>}</span>}
        {value !== null && !unavailable && (context || level) && <span className={styles.valueFoot}><span>{context}</span>{level && <Rating level={level} />}</span>}
      </div>
    </div>
  );
}

export const List = ({ label, children }: { label?: string; children: ReactNode }) => <ul role="list" className={styles.list} aria-label={label}>{children}</ul>;

type Entry = { name: string; detail?: string; badge?: { icon: IconName; color: string }; tag?: string; href?: string; standalone?: boolean };

/** Zeile einer Liste. Mit `href` führt sie weiter, `value` steht rechts. */
export function Row({ name, detail, badge, tag, value, href, standalone }: Entry & { value?: ReactNode }) {
  const Anchor = standalone ? "a" : Link;
  const id = useId();
  const content = (
    <>
      {badge && <Badge {...badge} />}
      <span className={styles.rowText}>
        <span>
          <span className={styles.rowName} id={`${id}n`}>{name}</span>
          {detail && <span className={styles.rowDetail} id={`${id}d`}>{detail}</span>}
        </span>
        {tag && <Tag>{tag}</Tag>}
        {value !== undefined && <span className={styles.rowValue}>{value}</span>}
      </span>
    </>
  );
  return (
    <li>
      {href
        ? <Anchor className={styles.row} href={href} aria-labelledby={`${id}n`} aria-describedby={detail && `${id}d`}>{content}<Icon name="next" className={styles.chevron} /></Anchor>
        : <div className={styles.row}>{content}</div>}
    </li>
  );
}

export const Tiles = ({ children }: { children: ReactNode }) => <ul role="list" className={styles.tiles}>{children}</ul>;

/** Große Fläche zum Tippen, für Dinge, die schnell gehen sollen. */
export function Tile({ name, detail, badge, tag, href }: Entry & { href: string }) {
  const id = useId();
  return (
    <li>
      <Link className={styles.tile} href={href} aria-labelledby={`${id}n`} aria-describedby={detail && `${id}d`}>
        {badge && <Badge {...badge} />}
        <span className={styles.rowName} id={`${id}n`}>{name}</span>
        {detail && <span className={styles.rowDetail} id={`${id}d`}>{detail}</span>}
        {tag && <Tag>{tag}</Tag>}
      </Link>
    </li>
  );
}

export { Button };

export const ButtonLink = ({ look = "secondary", icon, href, children }: { look?: Look; icon?: IconName; href: string; children: ReactNode }) => (
  <Link className={styles.button} data-look={look} href={href}>{icon && <Icon name={icon} />}{children}</Link>
);

export const Actions = ({ children }: { children: ReactNode }) => <div className={styles.actions}>{children}</div>;

const tones = { info: "info", good: "check", low: "warning", bad: "warning" } as const;

/** Rückmeldung in der Seite. `bad` wird sofort vorgelesen, der Rest bei Gelegenheit. */
export const Notice = ({ tone = "info", children }: { tone?: keyof typeof tones; children: ReactNode }) => (
  <div className={styles.notice} data-tone={tone} role={tone === "bad" ? "alert" : "status"}><Icon name={tones[tone]} /><div>{children}</div></div>
);

/** Noch nichts da: sagt, warum, und was man tun kann. */
export const Empty = ({ icon, title, action, children }: { icon: IconName; title: string; action?: ReactNode; children: ReactNode }) => (
  <div className={styles.empty}><Icon name={icon} /><h3>{title}</h3><p>{children}</p>{action && <Actions>{action}</Actions>}</div>
);

/** Fortschritt zu einem Ziel, etwa bei Gewohnheiten. */
export function Ring({ name, value, goal, unit }: { name: string; value: number; goal: number; unit?: string }) {
  const length = 2 * Math.PI * 45;
  const text = `${value.toLocaleString("de-DE")} von ${goal.toLocaleString("de-DE")}${unit ? ` ${unit}` : ""}`;
  return (
    <div className={styles.ring} role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(value, goal)} aria-valuetext={text}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="45" />
        {value > 0 && <circle cx="50" cy="50" r="45" strokeDasharray={length} strokeDashoffset={length * (1 - Math.min(value / goal, 1))} />}
      </svg>
      <span>{value.toLocaleString("de-DE")}/{goal.toLocaleString("de-DE")}</span>
    </div>
  );
}

/** Eingabefeld mit Name, Hilfe und Fehler. Beides wird vorgelesen, wenn das Feld den Fokus hat. */
export function Field({ label, hint, error, ...input }: ComponentProps<"input"> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  const described = [hint && `${id}h`, error && `${id}e`].filter(Boolean).join(" ");
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input {...input} id={id} aria-invalid={error ? true : undefined} aria-describedby={described || undefined} />
      {hint && <p id={`${id}h`}>{hint}</p>}
      {error && <p id={`${id}e`} className={styles.error} role="alert">{error}</p>}
    </div>
  );
}

/** Schalter als Zeile einer Liste. Er wirkt sofort, ohne „Speichern“. */
export function SwitchRow({ name, detail, ...input }: Omit<ComponentProps<"input">, "type" | "role"> & { name: string; detail?: string }) {
  const id = useId();
  return (
    <li>
      <label className={styles.row}>
        <span className={styles.rowText}><span><span className={styles.rowName} id={`${id}n`}>{name}</span>{detail && <span className={styles.rowDetail} id={`${id}d`}>{detail}</span>}</span></span>
        <input {...input} type="checkbox" role="switch" className={styles.switch} aria-labelledby={`${id}n`} aria-describedby={detail && `${id}d`} />
      </label>
    </li>
  );
}

/** Platzhalter in der Größe dessen, was gleich kommt. */
export const Skeleton = ({ height }: { height: number }) => <span className={styles.skeleton} style={{ height }} />;

export const Loading = ({ children }: { children: ReactNode }) => <div role="status"><span className={styles.srOnly}>Lädt</span>{children}</div>;
