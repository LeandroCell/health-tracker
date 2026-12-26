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
  await expect.poll(async () => (await (await page.request.get("/konto/export")).json()).daten.shares.length).toBe(on ? 1 : 0);
}
async function expectNothing(page: Page, secret: string) {
  await page.goto(PATH);
  await expect(page.getByText("Noch nichts zu vergleichen")).toBeVisible();
  // Auch im Quelltext der Seite darf nichts Fremdes stehen.
  expect(await page.content()).not.toContain(secret);
}

// Die Testdatenbank teilen sich alle Tests, deshalb steckt alles, was etwas freigibt, in einem Ablauf.
test("zu sehen ist nur, was beide freigegeben haben, und nach der Rücknahme sofort nichts mehr", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000);
  const other = await (await browser.newContext({ baseURL })).newPage();
  await person(page, 5000, 55);
  await person(other, 8000, 62);
  const [mine, theirs] = ["55 Schläge/min", "62 Schläge/min"];
  await expectNothing(page, theirs);
  await share(other, "Ruhepuls", true);
  await expectNothing(page, theirs); // Nur der andere gibt frei.
  await expectNothing(other, mine); // Von dort aus gesehen: Nur ich gebe frei.
  await share(page, "Ruhepuls", true);
  await page.goto(PATH);
  await expect(page.getByRole("heading", { name: "Ruhepuls" })).toBeVisible();
  await expect(page.getByRole("main").locator("dl")).toHaveText([`Du${mine}Andere Person${theirs}`]);
  await expectReadable(page, 8);
  // Nur der andere nimmt zurück, meine Freigabe bleibt an.
  await share(other, "Ruhepuls", false);
  await expectNothing(page, theirs);
  await share(page, "Ruhepuls", false);
  await other.context().close();
});

test("die Kachel unter Wir öffnet den Vergleich", async ({ page }) => {
  await signIn(page);
  await page.goto("/wir");
  const tile = page.getByRole("main").getByRole("link", { name: "Vergleich", exact: true });
  await expect(tile).not.toContainText("Stufe");
  await tile.click();
  await expect(page).toHaveURL(PATH);
  await expect(page.getByRole("heading", { level: 1, name: "Vergleich" })).toBeVisible();
});

test("ohne Anmeldung führt die Seite zur Anmeldung", async ({ page }) => {
  await page.goto(PATH);
  await expect(page).toHaveURL(/\/anmelden$/);
});
