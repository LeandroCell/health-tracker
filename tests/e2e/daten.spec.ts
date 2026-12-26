import { readFile } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";
import { createKey, expectReadable, packet, problem, send, setBroken, signIn } from "../support/konto";

async function download(page: Page) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Daten herunterladen" }).click()]);
  return { name: file.suggestedFilename(), content: JSON.parse(await readFile(await file.path(), "utf8")) };
}

const word = (page: Page) => page.getByLabel(/Tippe zur Bestätigung/);
const confirm = (page: Page) => page.getByRole("button", { name: "Endgültig löschen" });

test("Herunterladen liefert alle eigenen Werte und nichts vom anderen", async ({ page, browser, baseURL, request }) => {
  const email = await signIn(page);
  const key = await createKey(page);
  await send(request, key);
  const { name, content } = await download(page);
  expect(name).toMatch(/^health-tracker-\d{4}-\d\d-\d\d\.json$/);
  expect(content.konto).toBe(email);
  expect(content.daten.daily_metrics.map(({ day, metric, value }: Record<string, unknown>) => ({ day, metric, value }))).toEqual(expect.arrayContaining(packet.dailyMetrics));
  expect(content.daten.sync_runs).toHaveLength(1);
  expect(content.daten.ingest_keys).toHaveLength(1);
  expect(JSON.stringify(content)).not.toContain(key);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  expect((await download(other)).content.daten).toEqual({ daily_metrics: [], sleep_segments: [], entries: [], entry_fields: [], weight_profile: [], weight_entries: [], weight_photos: [], habits: [], habit_checks: [], foods: [], food_log: [], workouts: [], nutrition_goals: [], sync_runs: [], ingest_keys: [], read_keys: [], reminders: [], push_devices: [], settings: [], health_values: [], health_requests: [], recipes: [], recipe_items: [], shopping_items: [] });
  await other.context().close();
});

test("die Seite zum Löschen nennt auch das Tagebuch und die eigenen Lebensmittel", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Alle Daten löschen" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Tagebuch" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "deine eigenen Lebensmittel" })).toBeVisible();
});

test("der Download wird nirgends zwischengespeichert und braucht eine Anmeldung", async ({ page, request }) => {
  await signIn(page);
  expect((await page.request.get("/konto/export")).headers()["cache-control"]).toContain("no-store");
  const answer = await request.get("/konto/export", { maxRedirects: 0 });
  expect(answer.status()).toBe(307);
  expect(answer.headers().location).toBe("/anmelden");
});

test("Störung beim Herunterladen wird erklärt", async ({ page, request }) => {
  const email = await signIn(page);
  await setBroken(request, email, "daten");
  await page.getByRole("link", { name: "Daten herunterladen" }).click();
  await expect(problem(page)).toHaveText("Das Herunterladen hat nicht geklappt. Versuch es später noch einmal.");
  await expect(problem(page)).toBeInViewport();
  await setBroken(request, email, false);
  expect((await download(page)).content.konto).toBe(email);
});

test("bei einer Störung der Anmeldung lässt sich Herunterladen später wiederholen", async ({ page, request }) => {
  const email = await signIn(page);
  await setBroken(request, email, true);
  await page.getByRole("link", { name: "Daten herunterladen" }).click();
  await expect(page.getByRole("heading", { name: "Gerade nicht erreichbar" })).toBeVisible({ timeout: 12_000 });
});

test("Löschen: erst mit dem richtigen Wort, dann ist alles Eigene weg und nichts vom anderen", async ({ page, browser, baseURL, request }) => {
  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  const otherKey = await createKey(other);
  await send(request, otherKey);

  await signIn(page);
  const key = await createKey(page);
  await send(request, key);
  await page.getByRole("link", { name: "Alle Daten löschen" }).click();
  await word(page).fill("ja");
  await confirm(page).click();
  await expect(problem(page)).toHaveText("Tippe zur Bestätigung das Wort „löschen“ ein.");
  expect((await send(request, key)).status()).toBe(200);

  await word(page).fill(" Löschen ");
  await confirm(page).click();
  await expect(page.getByRole("status")).toHaveText("Alle deine Daten sind gelöscht.");
  await expect(page.getByRole("status")).toBeFocused();
  expect((await send(request, key)).status()).toBe(401);
  await page.getByRole("link", { name: "Zurück zu Konto" }).click();
  await expect(page.getByText("Noch kein Schlüssel")).toBeVisible();
  await expect(page.getByText("Noch keine Übertragung.")).toBeVisible();
  expect((await download(page)).content.daten.daily_metrics).toEqual([]);

  expect((await send(request, otherKey)).status()).toBe(200);
  expect((await download(other)).content.daten.daily_metrics).toHaveLength(packet.dailyMetrics.length);
  await other.context().close();
});

for (const broken of [true, "daten"] as const) test(`Störung beim Löschen wird erklärt, und es ist noch alles da: ${broken}`, async ({ page, request }) => {
  const email = await signIn(page);
  const key = await createKey(page);
  await page.goto("/konto/loeschen");
  await setBroken(request, email, broken);
  await word(page).fill("löschen");
  await confirm(page).click();
  await expect(problem(page)).toHaveText("Das hat nicht geklappt. Versuch es später noch einmal.");
  expect((await send(request, key)).status()).toBe(200);
});

test("ohne Internet bleibt die Löschseite stehen und erklärt es", async ({ page, context }) => {
  await signIn(page);
  await page.goto("/konto/loeschen");
  await context.setOffline(true);
  await word(page).fill("löschen");
  await confirm(page).click();
  await expect(problem(page)).toHaveText("Keine Verbindung. Sieh unter „Konto“ nach, ob es trotzdem geklappt hat.");
});

test("nach dem Löschen zeigt auch die Zurück-Taste nichts Altes", async ({ page }) => {
  await signIn(page);
  await createKey(page);
  await page.getByRole("link", { name: "Alle Daten löschen" }).click();
  await word(page).fill("löschen");
  await confirm(page).click();
  await expect(page.getByRole("status")).toHaveText("Alle deine Daten sind gelöscht.");
  await page.goBack();
  await expect(page.getByText("Noch kein Schlüssel")).toBeVisible();
});

test("ohne Anmeldung führen Seite und Löschen zur Anmeldung", async ({ page, context }) => {
  await signIn(page);
  await page.goto("/konto/loeschen");
  await context.clearCookies();
  await word(page).fill("löschen");
  await confirm(page).click();
  await expect(page).toHaveURL("/anmelden");
  await page.goto("/konto/loeschen");
  await expect(page).toHaveURL("/anmelden");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Löschseite ist gut lesbar und passt auf schmale Handys: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await signIn(page);
    await page.goto("/konto/loeschen");
    await word(page).fill("ja");
    await confirm(page).click();
    await expect(problem(page)).toBeVisible();
    await expectReadable(page, 10);
  });
}
