import { type Page, expect, test } from "@playwright/test";
import { expectReadable, problem, signIn } from "../support/konto";

const PATH = "/konto/freigaben";
const names = ["Schritte", "Schlafdauer", "Ruhepuls", "HRV der Apple Watch", "HRV der Garmin-Uhr"];
const toggle = (page: Page, name: string) => page.getByRole("list", { name: "Freigaben" }).getByRole("switch", { name });
const shares = async (page: Page) => ((await (await page.request.get("/konto/export")).json()).daten.shares as { metric: string }[]).map(({ metric }) => metric);

test("anfangs ist alles aus, jeder Schalter speichert sofort und lässt sich zurücknehmen", async ({ page }) => {
  await signIn(page);
  await page.goto("/konto");
  await page.getByRole("link", { name: "Freigaben" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Freigaben" })).toBeVisible();
  for (const name of names) await expect(toggle(page, name)).not.toBeChecked();
  await toggle(page, "Schritte").click();
  await expect.poll(() => shares(page)).toEqual(["steps"]);
  await toggle(page, "Ruhepuls").click();
  await expect.poll(() => shares(page)).toEqual(["resting_hr", "steps"]);
  await page.reload();
  await expect(toggle(page, "Schritte")).toBeChecked();
  await expect(toggle(page, "Ruhepuls")).toBeChecked();
  await toggle(page, "Schritte").click();
  await expect.poll(() => shares(page)).toEqual(["resting_hr"]);
  await page.reload();
  await expect(toggle(page, "Schritte")).not.toBeChecked();
});

test("auf zwei Geräten zugleich eingeschaltet ist kein Fehler", async ({ page }) => {
  await signIn(page);
  const other = await page.context().newPage();
  for (const device of [page, other]) await device.goto(PATH);
  await toggle(page, "Ruhepuls").click();
  await expect.poll(() => shares(page)).toEqual(["resting_hr"]);
  await toggle(other, "Ruhepuls").click();
  await expect(toggle(other, "Ruhepuls")).toBeChecked();
  await other.waitForLoadState("networkidle");
  await expect(problem(other)).toHaveCount(0);
  expect(await shares(page)).toEqual(["resting_hr"]);
});

test("ohne Internet springt der Schalter zurück und die Seite erklärt es", async ({ page, context }) => {
  await signIn(page);
  await page.goto(PATH);
  await expect(toggle(page, "Schritte")).toBeEnabled();
  await context.setOffline(true);
  await toggle(page, "Schritte").click();
  await expect(problem(page)).toContainText("Keine Verbindung.");
  await expect(toggle(page, "Schritte")).not.toBeChecked();
  await context.setOffline(false);
  expect(await shares(page)).toEqual([]);
});

test("geht nur die Antwort verloren, zeigt der Schalter trotzdem, was gespeichert ist", async ({ page }) => {
  await signIn(page);
  await page.goto(PATH);
  let lost = 0;
  await page.route(`**${PATH}`, async (route) => {
    if (route.request().method() !== "POST" || lost > 0) return route.continue();
    lost++;
    await route.fetch(); // Der Server speichert noch, aber die App erfährt es nicht.
    await route.abort();
  });
  await toggle(page, "Schritte").click();
  await expect(problem(page)).toContainText("sieh nach, was freigegeben ist");
  await expect(toggle(page, "Schritte")).toBeChecked();
  expect(await shares(page)).toEqual(["steps"]);
});

test("der andere sieht meine Schalter nicht", async ({ page, browser, baseURL }) => {
  await signIn(page);
  await page.goto(PATH);
  await toggle(page, "Schritte").click();
  await expect.poll(() => shares(page)).toEqual(["steps"]);
  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await other.goto(PATH);
  await expect(toggle(other, "Schritte")).not.toBeChecked();
  expect(await shares(other)).toEqual([]);
  await other.context().close();
});

test("ohne Anmeldung führt die Seite zur Anmeldung", async ({ page }) => {
  await page.goto(PATH);
  await expect(page).toHaveURL(/\/anmelden$/);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar: ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    await signIn(page);
    await page.goto(PATH);
    await expectReadable(page, 8);
    if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/freigaben-${info.project.name}-${colorScheme}.png` });
  });
}
