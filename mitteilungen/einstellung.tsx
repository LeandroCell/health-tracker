"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import styles from "../konto/einstellungen.module.css";
import { WhenReady } from "../tagebuch/bereit";
import { Actions, Button, Card, Field, List, Notice, SwitchRow } from "../ui/bausteine";
import { saveTime, sendTest, turnOff, turnOn } from "./aktionen";
import { currentSubscription } from "./geraet";

const DEFAULT_TIME = "20:00";
const LATEST = "23:30";
const OFFLINE = "Keine Verbindung. Lade die Seite neu und sieh nach, ob es trotzdem geklappt hat.";

const limits = {
  unsupported: { tone: "info", text: "Dieser Browser kann keine Mitteilungen empfangen." },
  iphone: { tone: "info", text: "Auf dem iPhone geht das nur in der App vom Home-Bildschirm." },
  denied: { tone: "low", text: "Mitteilungen sind für diese App ausgeschaltet. Erlaube sie in den Einstellungen des Geräts." },
} as const;
type Limit = keyof typeof limits;

function findLimit(): Limit | "none" {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    // Safari auf dem iPhone kennt Mitteilungen nur in der App vom Home-Bildschirm. Ein iPad meldet sich als Mac mit Touch.
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return apple && !(navigator as { standalone?: boolean }).standalone ? "iphone" : "unsupported";
  }
  return Notification.permission === "denied" ? "denied" : "none";
}

// Wer die Erlaubnis in den Einstellungen ändert und zurückkommt, sieht gleich den neuen Stand.
function subscribe(update: () => void) {
  document.addEventListener("visibilitychange", update);
  return () => document.removeEventListener("visibilitychange", update);
}

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

type Message = { tone: "good" | "bad"; text: string };
const bad = (text: string): Message => ({ tone: "bad", text });

/** „An“ heißt: Dieser Browser ist beim Dienst angemeldet, und seine Adresse ist beim Konto gespeichert. */
export function ReminderSetting({ publicKey, time, zone, endpoints }: { publicKey: string; time: string | null; zone: string | null; endpoints: string[] }) {
  const limit = useSyncExternalStore(subscribe, findLimit, () => undefined);
  const [endpoint, setEndpoint] = useState<string | null>(); // undefined: wird noch nachgesehen
  const [message, setMessage] = useState<Message>();
  const [timeError, setTimeError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const [, startSaving] = useTransition();
  const [testing, startTest] = useTransition();
  const on = !!endpoint && endpoints.includes(endpoint);
  const [shown, show] = useOptimistic(on);

  useEffect(() => {
    if (findLimit() === "unsupported" || findLimit() === "iphone") return;
    let current = true;
    currentSubscription().then((subscription) => current && setEndpoint(subscription?.endpoint ?? null), () => current && setEndpoint(null));
    return () => {
      current = false;
    };
  }, []);

  async function switchOn() {
    // Direkt im Tippen und vor jedem anderen await, sonst lehnt iOS ab.
    if ((await Notification.requestPermission()) !== "granted") return;
    let subscription: PushSubscription | undefined;
    try {
      const { pushManager } = await navigator.serviceWorker.ready;
      // Jedes Einschalten bekommt eine neue Adresse. So gehört ein Gerät nie zu zwei Konten.
      await (await pushManager.getSubscription())?.unsubscribe();
      setEndpoint(null);
      subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
      const result = await turnOn({ endpoint: subscription.endpoint, time: time ?? DEFAULT_TIME, timeZone: timeZone() });
      if (result) {
        await subscription.unsubscribe();
        return setMessage(bad(result.error));
      }
      setEndpoint(subscription.endpoint);
    } catch (error) {
      await subscription?.unsubscribe().catch(() => {});
      unstable_rethrow(error); // Weiterleitungen zur Anmeldung sind für Next.js auch Fehler.
      setMessage(bad(subscription ? OFFLINE : "Das Gerät ließ sich nicht anmelden. Versuch es später noch einmal."));
    }
  }

  async function switchOff() {
    try {
      const result = await turnOff({ endpoint: endpoint! });
      if (result) return setMessage(bad(result.error));
      await (await currentSubscription())?.unsubscribe();
      setEndpoint(null);
    } catch (error) {
      unstable_rethrow(error);
      setMessage(bad(OFFLINE));
    }
  }

  function change(wanted: boolean) {
    if (pending) return;
    setMessage(undefined);
    startTransition(async () => {
      show(wanted);
      await (wanted ? switchOn() : switchOff());
    });
  }

  function changeTime(value: string) {
    if (!value || value > LATEST) return setTimeError(`Wähle eine Uhrzeit bis ${LATEST} Uhr.`);
    setTimeError(undefined);
    // Nach einer Reise speichert auch dieselbe Uhrzeit, dann mit der neuen Zeitzone.
    if (value === time && zone === timeZone()) return;
    setMessage(undefined);
    startSaving(async () => {
      try {
        const result = await saveTime({ time: value, timeZone: timeZone() });
        setMessage(result ? bad(result.error) : { tone: "good", text: `Gespeichert: täglich ab ${value} Uhr.` });
      } catch (error) {
        unstable_rethrow(error);
        setMessage(bad(OFFLINE));
      }
    });
  }

  function test() {
    setMessage(undefined);
    startTest(async () => {
      try {
        const result = await sendTest({ endpoint: endpoint! });
        setMessage(result ? bad(result.error) : { tone: "good", text: "Die Testmitteilung ist unterwegs." });
      } catch (error) {
        unstable_rethrow(error);
        setMessage(bad(OFFLINE));
      }
    });
  }

  const blocked = limit && limit !== "none" ? limits[limit] : undefined;
  return (
    <div className={styles.stack}>
      <WhenReady>
        <List>
          <SwitchRow name="Auf diesem Gerät erinnern" checked={shown} disabled={endpoint === undefined || limit !== "none"} onChange={(event) => change(event.currentTarget.checked)} />
        </List>
        {shown && (
          <Card>
            {/* key: Kommt vom Server eine andere Uhrzeit, etwa von einem anderen Gerät, zeigt das Feld sie an. Ist es dieselbe, bleibt schon Getipptes stehen. */}
            <Field key={time ?? DEFAULT_TIME} label="Uhrzeit" type="time" max={LATEST} required defaultValue={time ?? DEFAULT_TIME} error={timeError} onBlur={(event) => changeTime(event.currentTarget.value)} />
            <Actions><Button pending={testing} onClick={test}>Testmitteilung schicken</Button></Actions>
          </Card>
        )}
      </WhenReady>
      {blocked && <Notice tone={blocked.tone}>{blocked.text}</Notice>}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </div>
  );
}
