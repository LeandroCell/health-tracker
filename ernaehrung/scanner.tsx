"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Notice } from "../ui/bausteine";
import { Button } from "../ui/knopf";
import { parseBarcode } from "./barcode";
import styles from "./ernaehrung.module.css";

const INTERVAL_MS = 250;
const MAX_WIDTH = 1280;

const problems = {
  denied: "Die Kamera ist nicht erlaubt. Du kannst sie in den Einstellungen deines Geräts erlauben oder die Nummer unten eintippen.",
  missing: "Keine Kamera gefunden. Tipp die Nummer unten ein.",
  failed: "Scannen klappt gerade nicht. Versuch es noch einmal oder tipp die Nummer unten ein.",
  paused: "Die Kamera ist aus, weil die App im Hintergrund war. Tippe auf „Barcode scannen“, um weiterzumachen.",
};
type Problem = keyof typeof problems;

// Immer dasselbe Objekt, sonst lädt der Leser die WASM-Datei bei jedem Start neu. Sie kommt von der eigenen Adresse, nie von einem CDN.
const overrides = { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/zxing/zxing_reader.wasm" : prefix + path) };

/** Lädt den Leser erst beim Scannen. */
async function loadReader() {
  const { prepareZXingModule, purgeZXingModule, readBarcodes } = await import("zxing-wasm/reader");
  try {
    await prepareZXingModule({ overrides, fireImmediately: true });
  } catch (error) {
    // Der Leser merkt sich auch ein gescheitertes Laden. Ohne das hier schlüge jeder weitere Versuch fehl.
    purgeZXingModule();
    throw error;
  }
  return (image: ImageData) => readBarcodes(image, { formats: ["EAN13", "EAN8", "UPCA", "ITF14"], tryHarder: true, maxNumberOfSymbols: 1 });
}

function explain(error: unknown): Problem {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  return "failed";
}

/**
 * Liest Barcodes mit der Kamera. Die Bilder bleiben im Browser, nach außen geht nur die Nummer über `onCode`.
 * Ein Code gilt erst, wenn er zweimal hintereinander gelesen wurde. Danach ist die Kamera sofort aus.
 */
export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<(() => void) | null>(null);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const stop = useCallback(() => {
    session.current?.();
    session.current = null;
    setRunning(false);
  }, []);

  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState !== "hidden" || !session.current) return;
      stop();
      setProblem("paused");
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      session.current?.();
      session.current = null;
    };
  }, [stop]);

  async function start() {
    const element = video.current!;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const end = () => {
      stopped = true;
      clearTimeout(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
      // Eine spät erlaubte alte Kamera darf einer neuen nicht das Bild wegnehmen.
      if (stream && element.srcObject === stream) element.srcObject = null;
    };
    session.current?.();
    session.current = end;
    setProblem(null);
    setRunning(true);

    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("Keine Kamera", "NotFoundError");
      const reader = loadReader();
      reader.catch(() => {}); // Fehler kommen beim Warten unten an.
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (stopped) return end();
      element.srcObject = stream;
      await element.play();
      const read = await reader;
      if (stopped) return;

      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      let last: string | null = null;
      const look = async () => {
        if (stopped) return;
        try {
          if (element.videoWidth > 0) {
            const scale = Math.min(1, MAX_WIDTH / element.videoWidth);
            canvas.width = Math.round(element.videoWidth * scale);
            canvas.height = Math.round(element.videoHeight * scale);
            context.drawImage(element, 0, 0, canvas.width, canvas.height);
            const results = await read(context.getImageData(0, 0, canvas.width, canvas.height));
            if (stopped) return;
            const code = results.map(({ text }) => parseBarcode(text)).find((parsed) => "code" in parsed)?.code ?? null;
            if (code && code === last) {
              stop();
              onCode(code);
              return;
            }
            if (code) last = code;
          }
          timer = setTimeout(look, INTERVAL_MS);
        } catch (error) {
          fail(error);
        }
      };
      timer = setTimeout(look, INTERVAL_MS);
    } catch (error) {
      fail(error);
    }

    function fail(error: unknown) {
      end();
      if (session.current !== end) return;
      session.current = null;
      setRunning(false);
      setProblem(explain(error));
    }
  }

  return (
    <div className={styles.stack}>
      <video ref={video} className={styles.camera} hidden={!running} playsInline muted aria-label="Kamerabild" />
      {running
        ? <Button onClick={stop}>Abbrechen</Button>
        : <Button look="primary" onClick={start}>Barcode scannen</Button>}
      <p className={styles.hint}>{running ? "Halte den Barcode ins Bild. " : ""}Bilder der Kamera verlassen dein Gerät nie. Nur die Nummer geht an den Server der App. Ist es kein eigenes Produkt, fragt er damit bei Open Food Facts nach.</p>
      {problem && <Notice tone={problem === "paused" ? "info" : problem === "failed" ? "bad" : "low"}>{problems[problem]}</Notice>}
    </div>
  );
}
