"use client";

import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { names } from "../heute/texte";
import { Sky } from "../schlaf/nordlicht";
import { Actions, Badge, Button, ButtonLink, Card, List, Notice, Row, Section } from "../ui/bausteine";
import { compareDays, curtainOf, shown } from "./anzeige";
import type { Message } from "./arbeiter";
import styles from "./import.module.css";
import { packetsOf, sizeOf } from "./paket";
import type { Found } from "./rechnen";

/** `done` zählt Pakete, `refused` Werte, `kept` Nächte, die schon da waren. */
type State =
  | { step: "choose"; problem?: string }
  | { step: "read"; percent: number }
  | { step: "check"; found: Found; done: number; refused: number; kept: number; problem?: string }
  | { step: "send"; found: Found; done: number }
  | { step: "ready"; found: Found; saved: number; refused: number; kept: number };

const problems: Record<number, string> = {
  401: "Du bist nicht mehr angemeldet. Melde dich in einem zweiten Tab an und lade dann hier weiter.",
  409: "Inzwischen ist ein anderes Konto angemeldet. Lade diese Seite neu, bevor du weitermachst.",
  429: "Das waren zu viele Anfragen. Warte zehn Minuten und lade dann weiter.",
};
const FAILED = "Das hat nicht geklappt. Versuch es später noch einmal.";
const OFFLINE = "Keine Verbindung. Was schon geladen ist, bleibt gespeichert.";

const icons = { sleep: "moon", pulse: "pulse", hrv: "heart", steps: "steps" } as const;
const colors = { sleep: "#5856d6", pulse: "#d7263d", hrv: "#a046b8", steps: "#2b7a4f" };

const count = (number: number, one: string, many: string) => `${number.toLocaleString("de-DE")} ${number === 1 ? one : many}`;
const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeZone: "UTC" });
const sizeOfAll = (packets: ReturnType<typeof packetsOf>) => packets.reduce((sum, packet) => sum + sizeOf(packet), 0);
/** Anteil der Nächte, die schon geladen sind. Die Tageswerte gehen vorher raus und zählen hier nicht. */
const nightShare = (packets: ReturnType<typeof packetsOf>, done: number) => {
  const nights = (list: typeof packets) => sizeOfAll(list.filter((packet) => "segments" in packet));
  return nights(packets.slice(0, done)) / (nights(packets) || 1);
};
const longDate = (day: string) => date.format(new Date(`${day}T00:00:00Z`));

export function Import({ person }: { person: { id: string; email: string } }) {
  const [state, setState] = useState<State>({ step: "choose" });
  const worker = useRef<Worker>(undefined);
  const sending = useRef<AbortController>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { step } = state;

  function stop() {
    worker.current?.terminate();
    sending.current?.abort();
  }
  useEffect(() => stop, []);

  // Der alte Inhalt verschwindet. Ohne neuen Platz ginge der Tastaturfokus verloren.
  const before = useRef(step);
  useEffect(() => {
    if (before.current !== step) stage.current?.focus();
    before.current = step;
  }, [step]);

  function read(file: File | undefined) {
    if (!file) return;
    stop();
    setState({ step: "read", percent: 0 });
    const reader = (worker.current = new Worker(new URL("./arbeiter.ts", import.meta.url), { type: "module" }));
    reader.onmessage = ({ data }: MessageEvent<Message>) => {
      if ("percent" in data) return setState({ step: "read", percent: data.percent });
      reader.terminate();
      setState("found" in data ? { step: "check", found: data.found, done: 0, refused: 0, kept: 0 } : { step: "choose", problem: data.error });
    };
    reader.onerror = () => {
      reader.terminate();
      setState({ step: "choose", problem: "Das hat nicht geklappt. Lade die Seite neu und versuch es noch einmal." });
    };
    reader.postMessage(file);
  }

  // Eine Datei neben dem Feld fallen zu lassen würde sie sonst im Browser öffnen und die Seite verlassen.
  const onDrop = useEffectEvent((event: DragEvent) => {
    event.preventDefault();
    if (step === "choose") read(event.dataTransfer?.files[0]);
  });
  useEffect(() => {
    const over = (event: DragEvent) => event.preventDefault();
    const drop = (event: DragEvent) => onDrop(event);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, []);

  /** Schickt ein Paket nach dem anderen. Bricht es ab, geht es später beim ersten fehlenden weiter. */
  async function send({ found, ...before }: Pick<State & { step: "check" }, "found" | "done" | "refused" | "kept">) {
    const control = (sending.current = new AbortController());
    let { done, refused, kept } = before;
    const pause = (problem?: string) => setState({ step: "check", found, done, refused, kept, problem });
    const packets = packetsOf(found);
    while (done < packets.length) {
      setState({ step: "send", found, done });
      try {
        const response = await fetch("/api/import", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ person: person.id, ...packets[done] }),
          signal: AbortSignal.any([control.signal, AbortSignal.timeout(40_000)]),
        });
        if (!response.ok) return pause(problems[response.status] ?? FAILED);
        const answer = (await response.json()) as { refused: number; kept?: number };
        refused += answer.refused;
        kept += answer.kept ?? 0;
      } catch {
        return pause(control.signal.aborted ? undefined : OFFLINE);
      }
      done += 1;
    }
    setState({ step: "ready", saved: sizeOfAll(packets) - refused, found, refused, kept });
  }

  switch (state.step) {
    case "choose":
      return (
        <Stage ref={stage} name="Export wählen">
          <div className={styles.drop}>
            <Badge icon="archive" color="#6e6e73" large />
            <h2>Alte Daten holen</h2>
            <p>Die Datei bleibt auf deinem Gerät. In die App kommen nur die Tageswerte und deine Schlafphasen.</p>
            <input ref={input} className={styles.file} type="file" accept=".zip,.xml" aria-label="Export aus Apple Health" tabIndex={-1} onChange={(event) => read(event.target.files?.[0])} />
            <Button look="primary" onClick={() => input.current?.click()}>Datei wählen</Button>
            <p className={styles.mouse}>Oder zieh sie auf diese Seite.</p>
          </div>
          {state.problem && <div className={styles.gap}><Notice tone="bad">{state.problem}</Notice></div>}
          <Section title="So bekommst du die Datei" footnote="Das iPhone braucht dafür ein paar Minuten.">
            <List>
              <Row name="1. Health öffnen" detail="Auf dem iPhone, dann oben rechts auf dein Bild tippen" />
              <Row name="2. Alle Gesundheitsdaten exportieren" detail="Steht ganz unten" />
              <Row name="3. Die ZIP-Datei hier wählen" detail="Am PC geht es am schnellsten, auf dem iPhone geht es auch" />
            </List>
          </Section>
        </Stage>
      );

    case "read":
      return (
        <Stage ref={stage} name="Datei wird gelesen">
          <div className={styles.drop}>
            <Progress title="Datei wird gelesen" percent={state.percent} detail="Lass die Seite so lange offen." />
            <Button onClick={() => { stop(); setState({ step: "choose" }); }}>Abbrechen</Button>
          </div>
        </Stage>
      );

    case "send": {
      const packets = packetsOf(state.found);
      const [done, all] = [sizeOfAll(packets.slice(0, state.done)), sizeOfAll(packets)];
      const percent = Math.floor((done / all) * 100);
      return (
        <Stage ref={stage} name="Werte werden geladen">
          <Night found={state.found} share={nightShare(packets, state.done)}>
            <Progress title="Werte werden geladen" percent={percent} detail={`${done.toLocaleString("de-DE")} von ${count(all, "Wert", "Werten")}`} />
          </Night>
          <Actions><Button onClick={stop}>Abbrechen</Button></Actions>
        </Stage>
      );
    }

    case "check": {
      const { found, done, problem } = state;
      const days = count(new Set(found.values.map(({ day }) => day)).size, "Tag", "Tage");
      const load = (
        <Section title="In die App laden">
          <Card>
            <p>Die Werte kommen in das Konto {person.email}. Hat ein Tag schon einen Wert von der Apple Watch, wird er ersetzt. Nächte, die schon Phasen haben, bleiben, wie sie sind.</p>
            {problem && <div className={styles.gap}><Notice tone="bad">{problem}</Notice></div>}
            <Actions>
              <Button look="primary" onClick={() => send(state)}>{done ? "Weiter laden" : "In die App laden"}</Button>
              <Button onClick={() => setState({ step: "choose" })}>Andere Datei</Button>
            </Actions>
          </Card>
        </Section>
      );
      // Nach einer Unterbrechung steht das Weiterladen oben, sonst übersieht man die Meldung.
      const paused = done > 0 || problem !== undefined;
      return (
        <Stage ref={stage} name={`${days} gefunden`}>
          <Night found={found} paused={paused} share={paused ? nightShare(packetsOf(found), done) : 1}>
            <div className={styles.hero}>
              <h2>{days} gefunden</h2>
              <p>{longDate(found.from)} bis {longDate(found.to)}</p>
            </div>
          </Night>
          {paused && <div className={styles.paused}>{load}</div>}
          <List label="Gefunden">
            {shown.map(({ metric, name }) => (
              <Row key={metric} name={names[name]} badge={{ icon: icons[name], color: colors[name] }} value={found.days[metric] ? count(found.days[metric], "Tag", "Tage") : "Kein Wert"} />
            ))}
            <Row name="Nächte mit Uhrzeiten" badge={{ icon: "moon", color: colors.sleep }} value={found.nights.length ? count(found.nights.length, "Nacht", "Nächte") : "Kein Wert"} />
          </List>
          <Section title="Woher die Werte kommen" footnote="Vom iPhone zählen nur Schritte, während die Uhr nichts gemessen hat. Andere Apps zählen nicht, sonst wäre vieles doppelt.">
            <List>
              <Row name="Zählt" detail={found.counted.join(", ")} />
              {found.ignored.length > 0 && <Row name="Zählt nicht" detail={found.ignored.join(", ")} />}
            </List>
          </Section>
          <Section title="Zum Vergleichen" footnote="Such diese Tage in Health. Weicht ein Wert deutlich ab, lade noch nichts.">
            <List label="Zum Vergleichen">{compareDays(found.values).map(({ day, text }) => <Row key={day} name={longDate(day)} detail={text} />)}</List>
          </Section>
          {!paused && load}
        </Stage>
      );
    }

    case "ready":
      return (
        <Stage ref={stage} name="Alles da">
          <Night found={state.found}>
            <div className={styles.hero}>
              <h2>Alles da</h2>
              <p>{count(state.saved, "Wert ist", "Werte sind")} in deinem Konto{state.found.nights.length > 0 && `, darunter ${count(state.found.nights.length, "Nacht", "Nächte")}`}.</p>
              {state.kept > 0 && <p>{count(state.kept, "Nacht war", "Nächte waren")} schon da und {state.kept === 1 ? "bleibt" : "bleiben"} unverändert.</p>}
              {state.refused > 0 && <p>{count(state.refused, "Wert war", "Werte waren")} unmöglich und {state.refused === 1 ? "fehlt" : "fehlen"}.</p>}
            </div>
          </Night>
          <Actions>
            {state.found.nights.length > 0 && <ButtonLink look="primary" href={`/trends/schlaf?ansicht=jahr&tag=${state.found.nights.at(-1)!.day}`}>Nächte ansehen</ButtonLink>}
            <ButtonLink look={state.found.nights.length ? "secondary" : "primary"} href="/">Zu Heute</ButtonLink>
            <Button onClick={() => setState({ step: "choose" })}>Noch eine Datei</Button>
          </Actions>
        </Stage>
      );
  }
}

/** Alle Nächte der Datei als Nordlicht. `share` ist der Anteil, der schon geladen ist. Ohne Phasen bleibt nur der Inhalt. */
function Night({ found, share = 1, paused, children }: { found: Found; share?: number; paused?: boolean; children: ReactNode }) {
  const curtain = useMemo(() => curtainOf(found.nights), [found]);
  return (
    <div className={styles.night} data-plain={curtain ? undefined : ""} data-paused={paused ? "" : undefined}>
      {curtain && <div className={styles.lights}><Sky light={curtain} share={share} /></div>}
      {children}
    </div>
  );
}

const Stage = ({ ref, name, children }: { ref: React.Ref<HTMLDivElement>; name: string; children: ReactNode }) => (
  <div ref={ref} className={styles.stage} role="group" aria-label={name} tabIndex={-1}>{children}</div>
);

const Progress = ({ title, percent, detail }: { title: string; percent: number; detail: string }) => (
  <>
    <span className={styles.percent} aria-hidden="true">{percent}<small>%</small></span>
    <div className={styles.bar} role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ transform: `scaleX(${percent / 100})` }} /></div>
    <h2>{title}</h2>
    <p>{detail}</p>
  </>
);
