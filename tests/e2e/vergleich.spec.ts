import { type Page, expect, test } from "@playwright/test";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, signIn } from "../support/konto";

const PATH = "/wir/vergleich";
const today = new Date().toISOString().slice(0, 10);

/** Schritte und Ruhepuls an den letzten drei Tagen, alle erfunden. */
async function person(page: Page, steps: number, pulse: number) {
  await signIn(page);
  const key = await createKey(page);
  const dailyMetrics = [1, 2, 3].flatMap((ago) => [{ day: shiftDay(today, -ago), metric: "steps", value: steps }, { day: shiftDay(today, -ago), metric: "resting_hr", value: pulse }]);
  expect((await page.request.post("/api/ingest", { data: { ...packet, dailyMetrics, sleepSegments: [] }, headers: { authorization: `Bearer ${key}` } })).status()).toBe(200);
}
async function share(page: Page, name: string, on: boolean) {
  await page.goto("/konto/freigaben");
  await page.getByRole("switch", { name }).click();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("switch", { name })).toBeChecked({ checked: on });
}

// Die Testdatenbank teilen sich alle Tests, deshalb steckt alles, was etwas freigibt, in einem Ablauf.
test("zu sehen ist nur, was beide freigegeben haben, und nach der Rücknahme sofort nichts mehr", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000);
  const other = await (await browser.newContext({ baseURL })).newPage();
  await person(page, 5000, 55);
  await person(other, 8000, 62);
  await page.goto(PATH);
  await expect(page.getByText("Noch nichts zu vergleichen")).toBeVisible();
  // Einseitig: Der andere gibt frei, ich nicht.
  await share(other, "Ruhepuls", true);
  await page.goto(PATH);
  await expect(page.getByText("Noch nichts zu vergleichen")).toBeVisible();
  await share(page, "Ruhepuls", true);
  await page.goto(PATH);
  await expect(page.getByRole("heading", { name: "Ruhepuls" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Schritte" })).toHaveCount(0);
  await expectReadable(page, 8);
  await share(other, "Ruhepuls", false);
  await share(page, "Ruhepuls", false);
  await page.goto(PATH);
  await expect(page.getByRole("heading", { name: "Ruhepuls" })).toHaveCount(0);
  await other.context().close();
});

test("ohne Anmeldung führt die Seite zur Anmeldung", async ({ page }) => {
  await page.goto(PATH);
  await expect(page).toHaveURL(/\/anmelden$/);
});
