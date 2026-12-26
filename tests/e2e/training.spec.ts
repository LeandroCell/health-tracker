import { type Page, expect, test } from "@playwright/test";
import { expectReadable, signIn } from "../support/konto";

const PATH = "/eintragen/training";
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const canvas = (page: Page) => page.getByRole("main").locator("canvas");
const picture = (page: Page) => page.locator("main canvas").screenshot();

async function open(page: Page, path = PATH) {
  await signIn(page);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test("beide Programme mit allen Tagen, und der Tag bleibt beim Zurückgehen", async ({ page }) => {
  await signIn(page);
  await page.goto("/eintragen");
  await page.getByRole("link", { name: "Training" }).click();
  await expect(heading(page, "Oberkörper A")).toBeVisible();
  await expect(page.getByRole("link", { name: /Bankdrücken/ })).toContainText("4 × 6–8, Pause 2:30");

  await page.getByRole("radio", { name: "Zuhause" }).check();
  await expect(heading(page, "Drücken und Bauch")).toBeVisible();
  await page.getByRole("radio", { name: "Donnerstag, Rücken und Arme" }).check();
  await expect(heading(page, "Rücken und Arme")).toBeVisible();
  await page.reload();
  await expect(heading(page, "Rücken und Arme")).toBeVisible();

  await page.getByRole("link", { name: /Superman mit Zug/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Superman mit Zug" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Nur dein Körper");
  await page.getByRole("link", { name: "Zurück zu Training" }).click();
  await expect(heading(page, "Rücken und Arme")).toBeVisible();
});

test("die Tage lassen sich mit der Tastatur wechseln", async ({ page }) => {
  await open(page);
  await page.getByRole("radio", { name: "Montag, Oberkörper A" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(heading(page, "Unterkörper A")).toBeVisible();
});

test("eine unsinnige Adresse zeigt den ersten Tag, eine unbekannte Übung gibt es nicht", async ({ page }) => {
  await open(page, `${PATH}?plan=mond&tag=9`);
  await expect(heading(page, "Oberkörper A")).toBeVisible();
  expect((await page.goto(`${PATH}/uebungen/gibt-es-nicht`))!.status()).toBe(404);
  await page.goto(`${PATH}/uebungen/liegestuetze?von=quatsch`);
  await expect(page.getByRole("link", { name: "Zurück zu Training" })).toHaveAttribute("href", `${PATH}?plan=gym&tag=1`);
});

test("Übungen finden: Muskel am Körper, Knopf, Suche und ohne Geräte", async ({ page }) => {
  await open(page, `${PATH}/uebungen`);
  const list = page.getByRole("list", { name: "Übungen" });
  const box = (await page.locator("[data-pick]").boundingBox())!;
  // Die Brust der linken Figur, etwas neben der Mitte.
  const unit = box.height / 8.35;
  const apart = Math.min(box.width / 4, 2.15 * unit);
  await page.mouse.click(box.x + box.width / 2 - apart + 0.5 * unit, box.y + box.height - (5.8 + 0.12) * unit);
  await expect(page.getByRole("checkbox", { name: "Brust" })).toBeChecked();
  await expect(list.getByRole("link", { name: "Bankdrücken", exact: true })).toBeVisible();
  await expect(list.getByRole("link", { name: "Kniebeuge", exact: true })).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Ohne Geräte" }).check();
  await expect(list.getByRole("link", { name: "Bankdrücken", exact: true })).toHaveCount(0);
  await expect(list.getByRole("link", { name: "Liegestütze", exact: true })).toBeVisible();

  await page.getByRole("searchbox", { name: "Übung suchen" }).fill("gibt es nicht");
  await expect(page.getByRole("status").filter({ hasText: "0 Übungen" })).toBeVisible();
  await page.getByRole("button", { name: "Filter zurücksetzen" }).click();
  await expect(page.getByRole("checkbox", { name: "Brust" })).not.toBeChecked();
  await page.getByRole("searchbox", { name: "Übung suchen" }).fill("KNIEBEUGE ohne");
  await expect(list.getByRole("listitem")).toHaveCount(1);
});

test("die Glut wandert mit dem Tag und steht danach still", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "WebKit zeichnet im Test nicht mit der Grafikkarte");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect(canvas(page)).toHaveAttribute("data-drawn", "");
  const first = await picture(page);
  await page.waitForTimeout(300);
  expect((await picture(page)).equals(first)).toBe(true);
  await page.getByRole("radio", { name: "Dienstag, Unterkörper A" }).check();
  await expect.poll(async () => (await picture(page)).equals(first)).toBe(false);
});

test("ohne Grafikkarte erscheint die einfache Figur", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await open(page);
  await expect(canvas(page)).not.toHaveAttribute("data-drawn");
  await expect(page.locator("main svg[viewBox] line[data-hot]").first()).toBeVisible();
});

test("ohne Anmeldung geht es zur Anmeldung", async ({ page }) => {
  for (const path of [PATH, `${PATH}/uebungen`, `${PATH}/uebungen/liegestuetze`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/anmelden/);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const [name, path, atLeast] of [["Plan", `${PATH}?plan=zuhause&tag=2`, 30], ["Liste", `${PATH}/uebungen`, 30], ["Übung", `${PATH}/uebungen/sprung-ausfallschritt`, 10]] as const) {
    test(`gut lesbar auf kleinen Bildschirmen und mit größter Schrift: ${name}, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 568 });
      await open(page, path);
      // Alle Zeilen sehen gleich aus, ein paar genügen.
      if (name === "Liste") await page.getByRole("searchbox").fill("liegestütze");
      await expectReadable(page, atLeast);
    });
  }
}
