import { type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, problem, send, setBroken, signIn } from "../support/konto";

const watch = (page: Page, name: string) => page.getByRole("radio", { name });
const keys = (page: Page) => page.getByRole("region", { name: "Schlüssel für den Kurzbefehl" });
/** Wählt, wartet auf die Antwort des Servers und lädt neu: So zeigt die Seite sicher den gespeicherten Stand. */
async function choose(page: Page, name: string) {
  const saved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/konto"));
  await page.locator("label", { has: watch(page, name) }).click();
  await (await saved).finished();
  await page.goto("/konto");
  await expect(watch(page, name)).toBeChecked();
}

test("ohne Auswahl bleibt alles wie bisher", async ({ page }) => {
  await signIn(page);
  await expect(watch(page, "Apple Watch")).not.toBeChecked();
  await expect(watch(page, "Garmin")).not.toBeChecked();
  await expect(keys(page)).toBeVisible();
  await page.goto("/trends/schlaf");
  await expect(page.getByRole("main")).toContainText("Der Kurzbefehl auf dem iPhone schickt deinen Schlaf.");
  await page.goto("/trends/herz");
  await expect(page.getByRole("main")).toContainText("Der Kurzbefehl auf dem iPhone schickt deine Herzwerte.");
});

test("mit Garmin spricht die App nicht mehr vom Kurzbefehl, beim anderen Konto schon", async ({ page, browser, baseURL }) => {
  await signIn(page);
  await choose(page, "Garmin");
  await expect(keys(page)).toHaveCount(0);

  await page.goto("/");
  const transfer = page.getByRole("region", { name: "Übertragung" });
  await expect(transfer).toContainText("Garmin ist noch nicht verbunden");
  await expect(transfer).not.toContainText("Kurzbefehl");
  await transfer.getByRole("link", { name: "Eintragen" }).click();
  await expect(page).toHaveURL("/eintragen");

  await page.goto("/trends/schlaf");
  await expect(page.getByRole("heading", { name: "Noch keine Nacht" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("sobald Garmin verbunden ist");
  await expect(page.getByRole("main")).not.toContainText("Kurzbefehl");

  await page.goto("/trends/herz");
  await expect(page.getByRole("main")).toContainText("Deine Herzwerte erscheinen hier, sobald Garmin verbunden ist.");
  await expect(page.getByRole("main")).not.toContainText("Apple Watch");
  await expect(page.getByRole("main")).not.toContainText("Kurzbefehl");

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await expect(watch(other, "Garmin")).not.toBeChecked();
  await expect(keys(other)).toBeVisible();
  await other.context().close();
});

test("mit Apple Watch bleibt der Weg über den Kurzbefehl", async ({ page }) => {
  await signIn(page);
  await choose(page, "Apple Watch");
  await expect(keys(page)).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Schlüssel erstellen" })).toBeVisible();
  await page.goto("/trends/herz");
  await expect(page.getByRole("main")).toContainText("Der Kurzbefehl auf dem iPhone schickt deine Herzwerte.");
  await expect(page.getByRole("main")).not.toContainText("Garmin");
});

test("ein aktiver Schlüssel bleibt auch mit Garmin sichtbar, bis er gesperrt ist", async ({ page }) => {
  await signIn(page);
  await createKey(page);
  await choose(page, "Garmin");
  await expect(keys(page).getByRole("listitem")).toHaveCount(1);
  page.on("dialog", (dialog) => dialog.accept());
  await keys(page).getByRole("button", { name: /sperren/ }).click();
  const done = page.getByRole("main").getByRole("status").filter({ hasText: "ist gesperrt" });
  await expect(done).toBeVisible();
  await expect(done).toBeFocused();
  await expect(keys(page)).toHaveCount(0);
  await page.reload();
  await expect(watch(page, "Garmin")).toBeChecked();
  await expect(keys(page)).toHaveCount(0);
});

test("vorhandene Werte bleiben mit Garmin sichtbar", async ({ page, request }) => {
  await signIn(page);
  const key = await createKey(page);
  await send(request, key);
  const yesterday = shiftDay(localDay(new Date(), "Europe/Berlin"), -1);
  const dailyMetrics = Array.from({ length: 20 }, (_, index) => ({ day: shiftDay(yesterday, -index), metric: "sleep_minutes", value: 420 }));
  await request.post("/api/ingest", { data: { ...packet, dailyMetrics }, headers: { authorization: `Bearer ${key}` } });
  await choose(page, "Garmin");
  await expect(page.getByRole("list", { name: "Letzte Übertragungen" }).getByRole("listitem")).toHaveCount(2);
  await page.goto("/");
  await expect(page.getByText("Zuletzt angekommen")).toBeVisible();
  await page.goto("/trends/schlaf");
  await expect(page.getByRole("region", { name: "Regelmäßigkeit" })).toContainText("7:00 bis 7:00");
  await expect(page.getByRole("main")).not.toContainText("Kurzbefehl");
});

test("schnelles Umentscheiden: Die letzte Wahl gilt, auch mit den Pfeiltasten", async ({ page }) => {
  await signIn(page);
  // Erst nach drei Antworten ist auch die letzte Wahl gespeichert. Früheres Neuladen würde sie abbrechen.
  let answers = 0;
  page.on("requestfinished", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/konto")) answers++;
  });
  await page.locator("label", { has: watch(page, "Garmin") }).click();
  await page.locator("label", { has: watch(page, "Apple Watch") }).click();
  await watch(page, "Apple Watch").focus(); // Safari gibt den Fokus beim Antippen nicht weiter.
  await page.keyboard.press("ArrowRight");
  await expect(watch(page, "Garmin")).toBeChecked();
  await expect(watch(page, "Garmin")).toBeFocused();
  await expect(keys(page)).toHaveCount(0);
  await expect.poll(() => answers).toBe(3);
  await page.reload();
  await expect(watch(page, "Garmin")).toBeChecked();
});

test("klappt das Speichern nicht, steht wieder die alte Wahl da", async ({ page, request }) => {
  const email = await signIn(page);
  await choose(page, "Apple Watch");
  await setBroken(request, email, true);
  await page.locator("label", { has: watch(page, "Garmin") }).click();
  await expect(problem(page)).toContainText("Das hat nicht geklappt");
  await expect(watch(page, "Apple Watch")).toBeChecked();
  await setBroken(request, email, false);

  await page.route("**/konto", (route) => route.abort());
  await page.locator("label", { has: watch(page, "Garmin") }).click();
  await expect(problem(page)).toContainText("Keine Verbindung");
  await expect(watch(page, "Apple Watch")).toBeChecked();
  await page.unroute("**/konto");

  await page.locator("label", { has: watch(page, "Garmin") }).click();
  await expect(keys(page)).toHaveCount(0);
  await expect(problem(page)).toHaveCount(0);
});

test("solange die Seite lädt, lässt sich nichts wählen, was nicht gespeichert würde", async ({ page }) => {
  await signIn(page);
  let load = () => {};
  const loaded = new Promise<void>((resolve) => (load = resolve));
  await page.route(/\.js(\?|$)/, async (route) => {
    await loaded;
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await expect(watch(page, "Garmin")).toBeDisabled();
  load();
  await expect(watch(page, "Garmin")).toBeEnabled();
  await choose(page, "Garmin");
});

test("zwei Geräte können gleichzeitig zum ersten Mal wählen", async ({ page, browser, baseURL }) => {
  const email = await signIn(page);
  const second = await (await browser.newContext({ baseURL })).newPage();
  await signIn(second, email);
  await Promise.all([page, second].map((device) => device.locator("label", { has: watch(device, "Garmin") }).click()));
  for (const device of [page, second]) {
    await expect(keys(device)).toHaveCount(0);
    await expect(problem(device)).toHaveCount(0);
  }
  await second.context().close();
});

test("ohne Anmeldung führt die Auswahl zur Anmeldung", async ({ page, context }) => {
  await signIn(page);
  await context.clearCookies();
  await page.locator("label", { has: watch(page, "Garmin") }).click();
  await expect(page).toHaveURL("/anmelden");
});

test("Alle Daten löschen vergisst auch die Uhr", async ({ page }) => {
  await signIn(page);
  await choose(page, "Garmin");
  await page.getByRole("link", { name: "Alle Daten löschen" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "gewählte Uhr" })).toBeVisible();
  await page.getByLabel(/Tippe zur Bestätigung/).fill("löschen");
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page.getByRole("status")).toContainText("gelöscht");
  await page.goto("/konto");
  await expect(watch(page, "Garmin")).not.toBeChecked();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`mit Garmin ist alles gut lesbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await signIn(page);
    await choose(page, "Garmin");
    await expectReadable(page, 10);
    for (const path of ["/", "/trends/schlaf"]) {
      await page.goto(path);
      await expect(page.getByRole("main")).toContainText("Garmin");
      await expectReadable(page, 3);
    }
  });
}
