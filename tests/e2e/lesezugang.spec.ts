import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { createKey, expectReadable, packet, problem, send, setBroken, signIn } from "../support/konto";

// Läuft durch alle Schichten: Browser, App, Lesezugang und eine Datenbank mit den echten Zugriffsregeln.
const accesses = (page: Page) => page.getByRole("list", { name: "Lesezugänge" }).getByRole("listitem");
const field = (page: Page) => page.getByLabel("Dein neuer API-Schlüssel zum Lesen");
const createButton = (page: Page) => page.getByRole("button", { name: "Lesezugang erstellen" });
const read = (request: APIRequestContext, key: string) => request.get("/api/read?from=2026-01-15&to=2026-01-15", { headers: { authorization: `Bearer ${key}` } });

async function createAccess(page: Page) {
  await createButton(page).click();
  await expect(field(page)).toHaveValue(/^hr_[\w-]{43}$/);
  return field(page).inputValue();
}

test("Lesezugang erstellen, damit lesen, sperren: danach kommt sofort nichts mehr", async ({ page, request }) => {
  await signIn(page);
  await expect(page.getByText("Noch kein Lesezugang")).toBeVisible();
  await expect(page.getByText(/\/api\/read$/)).toBeVisible();
  await send(request, await createKey(page));
  const key = await createAccess(page);
  await expect(accesses(page)).toContainText("Noch nie gelesen");

  const answer = await read(request, key);
  expect(answer.status()).toBe(200);
  const { dailyMetrics } = await answer.json();
  expect(dailyMetrics.map(({ day, metric, value }: Record<string, unknown>) => ({ day, metric, value }))).toEqual(expect.arrayContaining(packet.dailyMetrics));
  expect((await send(request, key)).status()).toBe(401);

  await page.reload();
  await expect(field(page)).toBeHidden();
  expect(await page.content()).not.toContain(key);
  await expect(accesses(page)).toContainText(/Zuletzt gelesen am .+ Uhr/);

  page.once("dialog", (dialog) => dialog.accept());
  await accesses(page).getByRole("button", { name: /sperren/ }).click();
  await expect(page.getByText("Noch kein Lesezugang")).toBeVisible();
  await expect(page.getByRole("region", { name: "Lesezugang für andere Programme" }).getByRole("status")).toBeFocused();
  expect((await read(request, key)).status()).toBe(401);
  await expect(page.getByRole("list", { name: "Schlüssel" }).getByRole("listitem")).toHaveCount(1);
});

test("Sperren lässt sich abbrechen", async ({ page, request }) => {
  await signIn(page);
  const key = await createAccess(page);
  page.once("dialog", (dialog) => dialog.dismiss());
  await accesses(page).getByRole("button", { name: /sperren/ }).click();
  await expect(accesses(page)).toHaveCount(1);
  expect((await read(request, key)).status()).toBe(200);
});

test("der andere sieht den Lesezugang nicht, kann ihn nicht sperren und liest nur Eigenes", async ({ page, browser, baseURL, request }) => {
  await signIn(page);
  await send(request, await createKey(page));
  const key = await createAccess(page);
  const hash = await accesses(page).locator("input[name=key]").inputValue();

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await expect(other.getByText("Noch kein Lesezugang")).toBeVisible();
  const otherKey = await createAccess(other);
  expect((await (await read(request, otherKey)).json()).dailyMetrics).toEqual([]);
  await accesses(other).locator("input[name=key]").evaluate((input: HTMLInputElement, value) => (input.value = value), hash);
  other.once("dialog", (dialog) => dialog.accept());
  await accesses(other).getByRole("button", { name: /sperren/ }).click();
  await expect(other.getByRole("alert").filter({ hasText: "nicht gesperrt" })).toBeVisible();
  await other.context().close();
  expect((await read(request, key)).status()).toBe(200);
});

test("„Alle Daten löschen“ beendet auch den Lesezugang", async ({ page, request }) => {
  await signIn(page);
  const key = await createAccess(page);
  await page.getByRole("link", { name: "Alle Daten löschen" }).click();
  await page.getByLabel(/Tippe zur Bestätigung/).fill("löschen");
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page.getByRole("status")).toHaveText("Alle deine Daten sind gelöscht.");
  expect((await read(request, key)).status()).toBe(401);
});

test("Störung beim Erstellen wird erklärt", async ({ page, request }) => {
  const email = await signIn(page);
  await setBroken(request, email, true);
  await createButton(page).click();
  await expect(problem(page)).toHaveText("Das hat nicht geklappt. Versuch es später noch einmal.");
  await expect(field(page)).toBeHidden();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Lesezugang ist gut lesbar, passt auf schmale Handys und behält den Fokus: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await signIn(page);
    await createButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(field(page)).toBeFocused();
    await expectReadable(page, 14);
  });
}
