"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Eine App vom Home-Bildschirm lädt beim Zurückkehren nicht neu. Sonst stünde hier morgens noch der Stand von gestern. */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const refresh = async () => {
      clearTimeout(retry);
      if (stopped || document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        // Nach dem Aufwecken heißt „online“ noch nicht verbunden. Scheitert refresh(), ersetzt Next.js die Seite durch die Offline-Seite.
        await fetch("/icon.svg", { method: "HEAD", cache: "no-store" });
      } catch {
        clearTimeout(retry);
        retry = setTimeout(refresh, 3_000);
        return;
      }
      if (!stopped) router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      stopped = true;
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [router]);
  return null;
}
