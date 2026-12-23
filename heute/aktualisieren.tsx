"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Eine App vom Home-Bildschirm lädt beim Zurückkehren nicht neu. Sonst stünde hier morgens noch der Stand von gestern. */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return null;
}
