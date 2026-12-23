import { expect, test } from "@playwright/test";
import { createKey, expectReadable, packet, send, setBroken, signIn } from "../support/konto";

test("ohne Anmeldung führt die Startseite zum Anmelden, ohne Navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/anmelden");
  await expect(page.getByRole("heading", { level: 1, name: "Anmelden" })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
});

test("Heute zeigt das Datum in deutscher Zeit", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await expect(page).toHaveTitle("Heute – Health Tracker");
  await expect(page.getByRole("heading", { level: 1, name: "Heute" })).toBeVisible();
  const today = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" }).format(new Date());
  await expect(page.getByRole("main").getByText(today)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
});

test("ohne Übertragung erklärt Heute den nächsten Schritt", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await expect(page.getByText("Noch nichts angekommen")).toBeVisible();
  await page.getByRole("link", { name: "Schlüssel erstellen" }).click();
  await expect(page).toHaveURL("/konto");
});

test("Heute zeigt die letzte eigene Übertragung und nie die des anderen", async ({ page, browser, baseURL, request }) => {
  await signIn(page);
  await send(request, await createKey(page));
  await page.goto("/");
  const transfer = page.getByRole("region", { name: "Übertragung" });
  await expect(transfer).toContainText("Zuletzt angekommen");
  await expect(transfer).toContainText(/\d{4} um \d\d:\d\d Uhr/);
  await expect(transfer).toContainText(/\d+ Werte/);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await other.goto("/");
  await expect(other.getByText("Noch nichts angekommen")).toBeVisible();
  await other.context().close();
});

test("Heute nennt abgelehnte Werte", async ({ page, request }) => {
  await signIn(page);
  const key = await createKey(page);
  const [first, ...rest] = packet.dailyMetrics;
  await request.post("/api/ingest", { data: { ...packet, dailyMetrics: [{ ...first, value: 9_999_999 }, ...rest] }, headers: { authorization: `Bearer ${key}` } });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Übertragung" })).toContainText("1 abgelehnt");
});

test("eine Störung wird erklärt", async ({ page, request }) => {
  const email = await signIn(page);
  await setBroken(request, email, true);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Gerade nicht erreichbar" })).toBeVisible();
  await setBroken(request, email, false);
  await page.getByRole("button", { name: "Noch einmal versuchen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Heute" })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Heute ist gut lesbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await signIn(page);
    await page.goto("/");
    await expectReadable(page, 8);
  });
}

for (const path of ["/", "/gibt-es-nicht"]) {
  test(`Suchmaschinen sollen ${path} nicht aufnehmen`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  });
}

test("beim Zurückkehren in die App erscheint der neue Stand", async ({ page, request }) => {
  await signIn(page);
  const key = await createKey(page);
  await page.goto("/");
  await expect(page.getByText("Noch nichts angekommen")).toBeVisible();
  await send(request, key);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("Zuletzt angekommen")).toBeVisible();
});
