import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("Dateien für den Browser enthalten keinen Verwaltungsschlüssel", () => {
  const files = readdirSync(".next/static", { recursive: true, encoding: "utf8" }).filter((name) => /\.(js|css|json|map)$/.test(name));
  expect(files.length).toBeGreaterThan(5);
  // Der Name bleibt stehen, wenn beim Bauen kein Wert da war. Sonst steht dort der Wert.
  const leaks = files.filter((name) => /SUPABASE_SECRET_KEY|sb_secret_|FOTO_SCHLUESSEL/.test(readFileSync(join(".next/static", name), "utf8")));
  expect(leaks).toEqual([]);
});
