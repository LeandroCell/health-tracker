import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { contrast } from "../support/contrast";

// Läuft durch alle Schichten: Browser, App, Empfang und eine Datenbank mit den echten Zugriffsregeln.
const packet = JSON.parse(readFileSync("contracts/fixtures/ingest-request.json", "utf8"));
const send = (request: APIRequestContext, key: string) => request.post("/api/ingest", { data: packet, headers: { authorization: `Bearer ${key}` } });
const keyField = (page: Page) => page.getByLabel("Dein neuer Schlüssel");
const keys = (page: Page) => page.getByRole("list", { name: "Schlüssel" }).getByRole("listitem");
const transfers = (page: Page) => page.getByRole("list", { name: "Letzte Übertragungen" }).getByRole("listitem");

async function signIn(page: Page, email = `konto-${randomUUID()}@example.test`) {
  await page.goto("/anmelden");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort").fill("richtiges-passwort");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Konto" })).toBeVisible();
  return email;
}

async function createKey(page: Page) {
  await page.getByRole("button", { name: "Schlüssel erstellen" }).click();
  await expect(keyField(page)).toHaveValue(/^ht_[\w-]{43}$/);
  return keyField(page).inputValue();
}

test("Schlüssel erstellen, damit senden, sperren: danach lehnt der Empfang ihn sofort ab", async ({ page, request }) => {
  await signIn(page);
  await expect(page.getByText("Noch kein Schlüssel.")).toBeVisible();
  await expect(page.getByText("Noch keine Übertragung.")).toBeVisible();

  const key = await createKey(page);
  await expect(keys(page)).toHaveCount(1);
  expect((await send(request, key)).status()).toBe(200);

  await page.reload();
  await expect(keyField(page)).toBeHidden();
  expect(await page.content()).not.toContain(key);
  await expect(transfers(page)).toHaveCount(1);
  await expect(transfers(page)).toContainText("4 Werte");

  page.once("dialog", (dialog) => dialog.accept());
  await keys(page).getByRole("button", { name: /sperren/ }).click();
  await expect(page.getByText("Noch kein Schlüssel.")).toBeVisible();
  expect((await send(request, key)).status()).toBe(401);
});

test("Sperren lässt sich abbrechen", async ({ page, request }) => {
  await signIn(page);
  const key = await createKey(page);
  page.once("dialog", (dialog) => dialog.dismiss());
  await keys(page).getByRole("button", { name: /sperren/ }).click();
  await expect(keys(page)).toHaveCount(1);
  expect((await send(request, key)).status()).toBe(200);
});

test("der andere sieht weder Schlüssel noch Übertragungen und kann nichts davon sperren", async ({ page, browser, baseURL, request }) => {
  await signIn(page);
  const key = await createKey(page);
  await send(request, key);
  await page.reload();
  const hash = await keys(page).locator("input[name=key]").inputValue();

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await expect(other.getByText("Noch kein Schlüssel.")).toBeVisible();
  await expect(other.getByText("Noch keine Übertragung.")).toBeVisible();
  await createKey(other);
  await keys(other).locator("input[name=key]").evaluate((field: HTMLInputElement, value) => (field.value = value), hash);
  other.once("dialog", (dialog) => dialog.accept());
  await keys(other).getByRole("button", { name: /sperren/ }).click();
  await expect(other.getByRole("alert").filter({ hasText: "nicht gesperrt" })).toBeVisible();
  await other.context().close();
  expect((await send(request, key)).status()).toBe(200);
});

test("abgelehnte Werte stehen bei der Übertragung", async ({ page, request }) => {
  await signIn(page);
  const key = await createKey(page);
  const data = { ...packet, dailyMetrics: [{ day: "2026-01-15", metric: "steps", value: 100 }, { day: "2026-01-15", metric: "resting_hr", value: 900 }] };
  await request.post("/api/ingest", { data, headers: { authorization: `Bearer ${key}` } });
  await page.reload();
  await expect(transfers(page)).toContainText("1 Wert, 1 abgelehnt");
});

test("Störung beim Erstellen wird erklärt", async ({ page, request }) => {
  const email = await signIn(page);
  await request.post("http://localhost:3211/auth/v1/stoerung", { data: { email, broken: true } });
  await page.getByRole("button", { name: "Schlüssel erstellen" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Das hat nicht geklappt. Versuch es später noch einmal.");
  await expect(keyField(page)).toBeHidden();
});

test("Kopieren legt den Schlüssel in die Zwischenablage", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Nur Chromium erlaubt Tests das Lesen der Zwischenablage.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  const key = await createKey(page);
  await page.getByRole("button", { name: "Kopieren" }).click();
  await expect(page.getByRole("button", { name: "Kopiert" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(key);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Konto ist gut lesbar, passt auf schmale Handys und behält den Fokus: ${colorScheme}`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await signIn(page);
    await page.getByRole("button", { name: "Schlüssel erstellen" }).focus();
    await page.keyboard.press("Enter");
    await expect(keyField(page)).toBeFocused();
    await send(request, await keyField(page).inputValue());
    await page.reload();
    await createKey(page);
    const texts = page.getByRole("main").locator("h1, h2, p, label, input:not([type=hidden]), button, li span, li strong");
    expect(await texts.count()).toBeGreaterThan(10);
    for (const text of await texts.all()) {
      const [color, background] = await text.evaluate((element) => {
        let holder: Element = element;
        while (getComputedStyle(holder).backgroundColor === "rgba(0, 0, 0, 0)" && holder.parentElement) holder = holder.parentElement;
        return [getComputedStyle(element).color, getComputedStyle(holder).backgroundColor] as const;
      });
      expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
    }
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
