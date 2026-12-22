import { defineConfig, devices } from "@playwright/test";

const port = 3210;
const authPort = 3211;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: `http://localhost:${port}` },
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
      // Gilt vor .env.local: Browsertests erreichen nie ein echtes Projekt.
      // Vercel rechnet in UTC, der Rechner zu Hause nicht.
      env: { TZ: "UTC", SUPABASE_URL: `http://localhost:${authPort}`, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", SUPABASE_SECRET_KEY: "sb_secret_test" },
    },
  ],
});
