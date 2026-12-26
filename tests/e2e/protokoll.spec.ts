import { type Page, expect, test } from "@playwright/test";
import { expectReadable, signIn } from "../support/konto";

// Tagesprotokoll. Alle Produkte und Mengen sind erfunden, jedes Konto ist neu und leer.
const PATH = "/eintragen/ernaehrung";
/** Kennt der Nachbau von Open Food Facts, siehe tests/support/anmeldung-server.mjs. */
const OFF = "2001234567893";
const OWN_CODE = "2005550001116";
const LARGEST = "html { font-size: 51px !important; }";

const day = (page: Page, name = "Heute") => page.getByRole("region", { name, exact: true });
const total = (page: Page, name: string) => day(page).getByRole("group", { name, exact: true });
const entries = (page: Page) => day(page).getByRole("group", { name: "Einträge" });
const own = (page: Page) => page.getByRole("region", { name: "Eigene Produkte" });
const results = (page: Page) => page.getByRole("region", { name: "Nährwerte" });

async function open(page: Page) {
  await signIn(page);
  await page.goto(PATH);
  await expect(page.getByRole("heading", { level: 2, name: "Heute" })).toBeVisible();
}

async function createFood(page: Page, values: Record<string, string>) {
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  for (const [label, text] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(text);
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ernährung" })).toBeVisible();
}

async function water(page: Page, ml: "250" | "500") {
  await day(page).getByRole("button", { name: `${ml} ml`, exact: true }).click();
  await expect(day(page).getByRole("status").filter({ hasText: `${ml} ml Wasser eingetragen.` })).toBeVisible();
}

test("braucht eine Anmeldung", async ({ request }) => {
  for (const path of [PATH, `${PATH}/ziele`]) expect((await request.get(path)).url()).toMatch(/\/anmelden$/);
});

test("Wasser: feste und eigene Mengen, ohne Ziel nur der Wert", async ({ page }) => {
  await open(page);
  await expect(total(page, "Wasser")).toHaveText("Wasser0 ml");
  await expect(day(page).getByText("Noch nichts eingetragen.")).toBeVisible();
  await water(page, "250");
  await water(page, "500");
  const field = day(page).getByLabel("Eigene Menge in ml");
  await field.fill("abc");
  await day(page).getByRole("button", { name: "Eintragen", exact: true }).click();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill("33,5");
  await day(page).getByRole("button", { name: "Eintragen", exact: true }).click();
  await expect(day(page).getByRole("status").filter({ hasText: "33,5 ml Wasser eingetragen." })).toBeVisible();
  await expect(field).toHaveValue("");
  await expect(total(page, "Wasser")).toContainText("783,5 ml");
  await expect(total(page, "Wasser").getByRole("meter")).toHaveCount(0);
  await expect(entries(page).getByRole("listitem")).toHaveCount(3);
  // Neu geladen ist alles noch da.
  await page.reload();
  await expect(total(page, "Wasser")).toContainText("783,5 ml");
});

test("Essen: eigenes Produkt aus der Liste und nach dem Scan, fehlende Angaben heißen „mindestens“", async ({ page }) => {
  await open(page);
  await createFood(page, { Name: "Haferflocken", "Nummer unter dem Barcode": OWN_CODE, "Energie in kcal": "370", "Eiweiß in g": "13,5", "Fett in g": "7", "Kohlenhydrate in g": "58" });
  await createFood(page, { Name: "Apfel", "Eiweiß in g": "0,3" });

  await own(page).getByRole("button", { name: "Apfel eintragen" }).click();
  await expect(own(page).getByRole("button", { name: "Apfel eintragen" })).toHaveAttribute("aria-expanded", "true");
  await own(page).getByLabel("Menge in g").fill("150");
  await own(page).getByRole("button", { name: "Eintragen", exact: true }).click();
  await expect(own(page).getByRole("status")).toHaveText("150 g „Apfel“ eingetragen.");
  await expect(total(page, "Energie")).toContainText("keine Angabe");
  await expect(total(page, "Energie")).toContainText("1 Eintrag ohne Angabe");

  await page.getByLabel("Nummer unter dem Barcode").fill(OWN_CODE);
  await page.getByLabel("Nummer unter dem Barcode").press("Enter");
  await expect(results(page).getByRole("heading", { level: 3, name: "Haferflocken" })).toBeVisible();
  await results(page).getByLabel("Menge in g").fill("50");
  await results(page).getByRole("button", { name: "Eintragen" }).click();
  await expect(results(page).getByRole("status").filter({ hasText: "50 g „Haferflocken“ eingetragen." })).toBeVisible();

  await expect(total(page, "Energie")).toContainText("mindestens 185 kcal");
  await expect(total(page, "Energie")).toContainText("1 Eintrag ohne Angabe");
  await expect(total(page, "Eiweiß")).toContainText("7,2 g");
  await expect(total(page, "Eiweiß")).not.toContainText("mindestens");
  await expect(entries(page).getByRole("button", { name: /Haferflocken/ })).toContainText("50 g, 185 kcal");
  await expect(entries(page).getByRole("button", { name: /Apfel/ })).toContainText("150 g, kcal: keine Angabe");
});

test("ein Fund von Open Food Facts lässt sich gleich eintragen", async ({ page }) => {
  await open(page);
  await page.getByLabel("Nummer unter dem Barcode").fill(OFF);
  await page.getByLabel("Nummer unter dem Barcode").press("Enter");
  await expect(results(page).getByRole("heading", { level: 3, name: "Haferkekse" })).toBeVisible();
  await results(page).getByRole("button", { name: "Eintragen" }).click();
  const sheet = page.getByRole("dialog", { name: "Haferkekse" });
  await expect(sheet.getByRole("group", { name: "Energie" })).toHaveText("452 kcal");
  await sheet.getByLabel("Menge in g").fill("50");
  await expect(sheet.getByRole("group", { name: "Energie" })).toHaveText("226 kcal");
  await sheet.getByRole("button", { name: "Eintragen" }).click();
  await expect(sheet).toBeHidden();
  await expect(results(page).getByRole("status").filter({ hasText: "50 g „Haferkekse“ eingetragen." })).toBeVisible();
  await expect(entries(page).getByRole("button", { name: /Haferkekse/ })).toContainText("50 g, 226 kcal");
});

test("Ziele: freiwillig, mit Balken, über dem Ziel voll und ohne Bewertung", async ({ page }) => {
  await open(page);
  await water(page, "500");
  await water(page, "500");
  await day(page).getByRole("link", { name: "Ziele festlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ziele" })).toBeVisible();
  for (const label of ["Energie in kcal", "Eiweiß in g", "Fett in g", "Kohlenhydrate in g", "Wasser in ml"]) await expect(page.getByLabel(label)).toHaveValue("");
  await page.getByLabel("Energie in kcal").fill("2,5");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByLabel("Energie in kcal")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Energie in kcal")).toBeFocused();
  await page.getByLabel("Energie in kcal").fill("2100");
  await page.getByLabel("Wasser in ml").fill("750");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Heute" })).toBeVisible();
  await expect(total(page, "Energie")).toContainText("0 von 2.100 kcal");
  await expect(total(page, "Energie").getByRole("meter")).toHaveAttribute("aria-valuetext", "0 von 2.100 kcal");
  const meter = total(page, "Wasser").getByRole("meter");
  await expect(meter).toHaveAttribute("aria-valuetext", "1.000 von 750 ml");
  await expect(meter).toHaveAttribute("aria-valuenow", "750");
  const width = await meter.evaluate((bar) => [bar.getBoundingClientRect().width, bar.firstElementChild!.getBoundingClientRect().width]);
  expect(width[1]).toBeCloseTo(width[0]!, 0);
  await expect(total(page, "Eiweiß").getByRole("meter")).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText(/zu viel|zu wenig|Warnung|\bgut\b|geschafft/i);

  await day(page).getByRole("link", { name: "Ziele festlegen" }).click();
  await expect(page.getByLabel("Wasser in ml")).toHaveValue("750");
  await page.getByLabel("Wasser in ml").fill("");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(total(page, "Wasser").getByRole("meter")).toHaveCount(0);
  await expect(total(page, "Energie").getByRole("meter")).toHaveCount(1);
});

test("Menge ändern und löschen, mit Rückfrage und sinnvollem Fokus", async ({ page }) => {
  await open(page);
  await water(page, "250");
  const row = entries(page).getByRole("button", { name: /Wasser/ });
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  const amount = entries(page).getByLabel("Menge in ml");
  await expect(amount).toHaveValue("250");
  await amount.fill("300");
  await entries(page).getByRole("button", { name: "Speichern" }).click();
  await expect(row).toContainText("300 ml");
  await expect(row).toBeFocused();
  await expect(total(page, "Wasser")).toContainText("300 ml");

  await row.click();
  page.once("dialog", (dialog) => void dialog.dismiss());
  await entries(page).getByRole("button", { name: "Löschen" }).click();
  await expect(row).toBeVisible();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("„Wasser“ löschen? Das lässt sich nicht rückgängig machen.");
    void dialog.accept();
  });
  await entries(page).getByRole("button", { name: "Löschen" }).click();
  await expect(day(page).getByRole("status").filter({ hasText: "„Wasser“ gelöscht." })).toBeVisible();
  await expect(day(page).getByRole("heading", { name: "Einträge" })).toBeFocused();
  await expect(day(page).getByText("Noch nichts eingetragen.")).toBeVisible();
  await expect(total(page, "Wasser")).toContainText("0 ml");
});

test("voriger Tag: eigene Einträge, und künftige Tage gibt es nicht", async ({ page }) => {
  await open(page);
  await water(page, "250");
  const next = day(page).getByRole("link", { name: "Nächster Tag" });
  await expect(next).toHaveAttribute("aria-disabled", "true");

  await day(page).getByRole("link", { name: "Voriger Tag" }).click();
  await expect(page).toHaveURL(/\?tag=\d{4}-\d\d-\d\d$/);
  await expect(day(page, "Gestern")).toBeVisible();
  await expect(day(page, "Gestern").getByText("Noch nichts eingetragen.")).toBeVisible();
  await day(page, "Gestern").getByRole("button", { name: "500 ml", exact: true }).click();
  await expect(day(page, "Gestern").getByRole("group", { name: "Wasser", exact: true })).toContainText("500 ml");
  await page.reload();
  await expect(day(page, "Gestern").getByRole("group", { name: "Wasser", exact: true })).toContainText("500 ml");

  await day(page, "Gestern").getByRole("link", { name: "Voriger Tag" }).click();
  await expect(day(page, "Gestern")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("region").nth(1).getByText("Noch nichts eingetragen.")).toBeVisible();
  await page.getByRole("link", { name: "Nächster Tag" }).click();
  await expect(day(page, "Gestern")).toBeVisible();
  await day(page, "Gestern").getByRole("link", { name: "Nächster Tag" }).click();
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  await expect(total(page, "Wasser")).toContainText("250 ml");

  await page.goto(`${PATH}?tag=2999-01-01`);
  await expect(day(page)).toBeVisible();
  await expect(total(page, "Wasser")).toContainText("250 ml");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar und bei größter Schrift ohne Überlauf: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page);
    await createFood(page, { Name: "Vollkornbrot mit sehr langem Namen", "Energie in kcal": "240" });
    await own(page).getByRole("button", { name: /eintragen$/ }).click();
    await own(page).getByLabel("Menge in g").fill("80");
    await own(page).getByRole("button", { name: "Eintragen", exact: true }).click();
    await water(page, "500");
    await day(page).getByRole("link", { name: "Ziele festlegen" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ziele" })).toBeVisible();
    await expectReadable(page, 8);
    await page.reload();
    await page.getByLabel("Energie in kcal").fill("2100");
    await page.getByLabel("Wasser in ml").fill("2000");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(total(page, "Energie").getByRole("meter")).toBeVisible();
    await entries(page).getByRole("button", { name: /Vollkornbrot/ }).click();
    await expectReadable(page, 30);
    await page.addStyleTag({ content: LARGEST });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("Tippflächen sind groß genug", async ({ page, isMobile }) => {
  test.skip(!isMobile, "gilt für Finger");
  await open(page);
  await water(page, "250");
  const targets = [
    day(page).getByRole("link", { name: "Voriger Tag" }), day(page).getByRole("link", { name: "Nächster Tag" }),
    day(page).getByRole("button", { name: "250 ml", exact: true }), day(page).getByRole("button", { name: "500 ml", exact: true }), entries(page).getByRole("button", { name: /Wasser/ }),
  ];
  for (const target of targets) {
    const box = (await target.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

test("geht die Antwort verloren: dieselbe Menge bleibt ein Eintrag, eine andere wird ein neuer", async ({ page }) => {
  await open(page);
  let lost = 0;
  await page.route(`**${PATH}`, async (route) => {
    if (route.request().method() !== "POST" || lost > 0) return route.continue();
    lost++;
    await route.fetch(); // Der Server speichert noch, aber die App erfährt es nicht.
    await route.abort();
  });
  const button = (ml: string) => day(page).getByRole("button", { name: `${ml} ml`, exact: true });
  const failed = day(page).getByRole("alert");
  await button("250").click();
  await expect(failed).toBeVisible();
  // Gescheitert ist der Knopf, nicht das Feld daneben.
  await expect(day(page).getByLabel("Eigene Menge in ml")).not.toHaveAttribute("aria-invalid", "true");
  await water(page, "250");
  await expect(failed).toHaveCount(0);
  await expect(total(page, "Wasser")).toContainText("250 ml");

  lost = 0;
  await button("250").click();
  await expect(failed).toBeVisible();
  await expect(day(page).getByText("250 ml Wasser eingetragen.")).toHaveCount(0);
  await water(page, "500");
  await expect(total(page, "Wasser")).toContainText("1.000 ml");
  await expect(entries(page).getByRole("listitem")).toHaveCount(3);
});

const canvas = (page: Page) => page.getByRole("main").locator("canvas");
const plainSlice = (page: Page) => page.getByRole("main").locator("canvas + span");

test("die Scheibe wird gezeichnet, auch nachdem das System die Grafik weggenommen hat", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "nur Chromium kann den Verlust nachstellen");
  await open(page);
  await expect(canvas(page)).toHaveAttribute("data-drawn");
  await expect(plainSlice(page)).toBeHidden();
  await canvas(page).evaluate((element: HTMLCanvasElement) => {
    const extension = element.getContext("webgl")!.getExtension("WEBGL_lose_context")!;
    element.addEventListener("webglcontextlost", () => setTimeout(() => extension.restoreContext(), 700), { once: true });
    extension.loseContext();
  });
  await expect(canvas(page)).not.toHaveAttribute("data-drawn");
  await expect(plainSlice(page)).toBeVisible();
  await expect(canvas(page)).toHaveAttribute("data-drawn");
});

test("bei reduzierter Bewegung steht das Bild still und folgt trotzdem neuen Werten", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "das simulierte iPhone hat hier keine Grafikkarte");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const draw = WebGLRenderingContext.prototype.drawArrays;
    const seen = window as unknown as { drawn: number };
    seen.drawn = 0;
    WebGLRenderingContext.prototype.drawArrays = function (...values) {
      seen.drawn++;
      return draw.apply(this, values);
    };
  });
  const drawn = () => page.evaluate(() => (window as unknown as { drawn: number }).drawn);
  await open(page);
  await expect(canvas(page)).toHaveAttribute("data-drawn");
  await page.waitForTimeout(500);
  const before = await drawn();
  await page.waitForTimeout(500);
  expect(await drawn()).toBe(before);
  await water(page, "500");
  await expect.poll(drawn).toBeGreaterThan(before);
});

test("ohne Grafikkarte steht eine einfache Scheibe da", async ({ page }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await open(page);
  await expect(plainSlice(page)).toBeVisible();
  await expect(canvas(page)).not.toHaveAttribute("data-drawn");
});
