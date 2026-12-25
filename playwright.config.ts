import { generateKeyPairSync } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const port = 3210;
const authPort = 3211;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  // Läuft ein Service Worker, kann Playwright in WebKit keine Anfragen mehr abfangen. Geprüft wird er in homebildschirm.spec.ts.
  use: { baseURL: `http://localhost:${port}`, serviceWorkers: "block" },
  projects: [
    { name: "iphone", use: { ...devices["iPhone 15"] } },
    { name: "pc", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: [
    { command: `node tests/support/anmeldung-server.mjs ${authPort}`, url: `http://localhost:${authPort}/auth/v1/bereit`, reuseExistingServer: false },
    // Prüft den fertigen Build. Vorher muss `npm run build` gelaufen sein.
    {
      command: `npm run start -- --port ${port}`,
      port,
      reuseExistingServer: false,
      // Gilt vor .env.local: Browsertests erreichen nie ein echtes Projekt und nie Open Food Facts.
      // Vercel rechnet in UTC, der Rechner zu Hause nicht.
      env: {
        TZ: "UTC", SUPABASE_URL: `http://localhost:${authPort}`, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", SUPABASE_SECRET_KEY: "sb_secret_test", OPEN_FOOD_FACTS_URL: `http://localhost:${authPort}`, FOTO_SCHLUESSEL: Buffer.alloc(32, "test").toString("base64"),
        // Testschlüssel, bei jedem Lauf neu erzeugt. Echte Push-Dienste erreichen die Tests nie.
        MITTEILUNGEN_SCHLUESSEL: generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
        CRON_SECRET: "cron-geheimnis-nur-fuer-tests",
      },
    },
  ],
});
