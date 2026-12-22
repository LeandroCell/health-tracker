import { defineConfig, devices } from "@playwright/test";

const port = 3210;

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
  // Prüft den fertigen Build. Vorher muss `npm run build` gelaufen sein.
  webServer: { command: `npm run start -- --port ${port}`, port, reuseExistingServer: false },
});
