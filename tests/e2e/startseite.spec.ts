import { expect, test } from "@playwright/test";
import { contrast } from "../support/contrast";

test("zeigt Name und Stand der App", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Health Tracker");
  await expect(page.getByRole("heading", { level: 1, name: "Health Tracker" })).toBeVisible();
  await expect(page.getByText("Hier entsteht unser Tracker. Daten gibt es noch keine.")).toBeVisible();
});

test("Sprache der Seite ist Deutsch", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
});

test("lädt ohne Fehler in der Konsole", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("ragt bei doppelter Schriftgröße auf schmalem Handy nicht heraus", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const heading = page.getByRole("heading", { level: 1 });
  const before = (await heading.boundingBox())!.height;
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect((await heading.boundingBox())!.height).toBeGreaterThan(before * 1.5);
  const { content, visible } = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    visible: document.documentElement.clientWidth,
  }));
  expect(content).toBeLessThanOrEqual(visible);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Text ist gut lesbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const texts = page.locator("h1, p");
    expect(await texts.count()).toBeGreaterThan(1);
    for (const text of await texts.all()) {
      const color = await text.evaluate((element) => getComputedStyle(element).color);
      expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
    }
    const dark = contrast(background, "rgb(0, 0, 0)") < 2;
    expect(dark).toBe(colorScheme === "dark");
  });
}

for (const path of ["/", "/gibt-es-nicht"]) {
  test(`Suchmaschinen sollen ${path} nicht aufnehmen`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  });
}
