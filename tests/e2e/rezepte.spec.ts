import { type Page, expect, test } from "@playwright/test";
import { expectReadable, signIn } from "../support/konto";

// Rezepte und Einkaufsliste. Alle Produkte, Rezepte und Mengen sind erfunden, jedes Konto ist neu und leer.
const PATH = "/eintragen/ernaehrung";
const LARGEST = "html { font-size: 51px !important; }";

const day = (page: Page) => page.getByRole("region", { name: "Heute", exact: true });
const entries = (page: Page) => day(page).getByRole("group", { name: "Einträge" });
const total = (page: Page, name: string) => day(page).getByRole("group", { name, exact: true });
const recipes = (page: Page) => page.getByRole("region", { name: "Rezepte" });
const own = (page: Page) => page.getByRole("region", { name: "Eigene Produkte" });
const item = (page: Page, number: number) => page.getByRole("group", { name: `Zutat ${number}`, exact: true });
const shopping = (page: Page) => page.getByRole("list", { name: "Einkaufsliste" });

async function open(page: Page) {
  await signIn(page);
  await page.goto(PATH);
  await expect(page.getByRole("heading", { level: 2, name: "Heute" })).toBeVisible();
}

async function createFood(page: Page, values: Record<string, string>, ml = false) {
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  for (const [label, text] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(text);
  if (ml) await page.getByLabel("je 100 ml").check();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ernährung" })).toBeVisible();
}

/** Haferflocken mit kcal, Hafermilch ohne. */
async function createFoods(page: Page) {
  await createFood(page, { Name: "Haferflocken", "Energie in kcal": "370", "Eiweiß in g": "13,5", "Fett in g": "7", "Kohlenhydrate in g": "58" });
  await createFood(page, { Name: "Hafermilch", "Eiweiß in g": "1" }, true);
}

async function createRecipe(page: Page, name: string, portions: string, items: [product: string, amount: string][]) {
  await recipes(page).getByRole("link", { name: "Rezept anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rezept anlegen" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Portionen", { exact: true }).fill(portions);
  for (const [index, [product, amount]] of items.entries()) {
    if (index > 0) await page.getByRole("button", { name: "Zutat hinzufügen" }).click();
    await item(page, index + 1).getByLabel("Produkt").selectOption({ label: product });
    await item(page, index + 1).getByLabel(/^Menge/).fill(amount);
  }
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ernährung" })).toBeVisible();
}

/** Porridge für zwei Portionen: 80 g Haferflocken und 300 ml Hafermilch. */
async function porridge(page: Page) {
  await createFoods(page);
  await createRecipe(page, "Porridge", "2", [["Haferflocken", "80"], ["Hafermilch", "300"]]);
}

async function eat(page: Page, portions: string, name = "Porridge") {
  const toggle = recipes(page).getByRole("button", { name: `${name} eintragen` });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await recipes(page).getByLabel("Portionen").fill(portions);
  await recipes(page).getByRole("button", { name: "Eintragen", exact: true }).click();
}

test("braucht eine Anmeldung", async ({ request }) => {
  for (const path of [`${PATH}/rezept`, `${PATH}/rezept/00000000-0000-4000-8000-0000000000d1`, `${PATH}/einkauf`]) expect((await request.get(path)).url()).toMatch(/\/anmelden$/);
});

test("ohne Rezepte und ohne eigene Produkte: Hinweise, wie es weitergeht", async ({ page }) => {
  await open(page);
  await expect(recipes(page).getByRole("heading", { name: "Noch keine Rezepte" })).toBeVisible();
  await expect(recipes(page).getByRole("link", { name: "Einkaufsliste" })).toBeVisible();
  await recipes(page).getByRole("link", { name: "Rezept anlegen" }).click();
  await expect(page.getByRole("heading", { name: "Noch keine eigenen Produkte" })).toBeVisible();
  await page.getByRole("link", { name: "Produkt anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Produkt anlegen" })).toBeVisible();
});

test("anlegen und ändern: Meldungen je Feld, Fokus aufs erste, behaltene Zutaten bleiben", async ({ page }) => {
  await open(page);
  await createFoods(page);
  await recipes(page).getByRole("link", { name: "Rezept anlegen" }).click();
  await expect(page.getByLabel("Portionen", { exact: true })).toHaveValue("1");
  await page.getByLabel("Portionen", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Name", { exact: true })).toHaveAccessibleDescription("Gib einen Namen ein.");
  await expect(page.getByLabel("Portionen", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(item(page, 1).getByLabel("Produkt")).toHaveAccessibleDescription("Wähl ein Produkt.");
  await expect(item(page, 1).getByLabel("Menge")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Name", { exact: true }).fill("Porridge");
  await page.getByLabel("Portionen", { exact: true }).fill("2");
  await item(page, 1).getByLabel("Produkt").selectOption({ label: "Haferflocken" });
  await expect(item(page, 1).getByLabel("Menge in g")).toHaveAttribute("inputmode", "decimal");
  await item(page, 1).getByLabel("Menge in g").fill("80");
  await page.getByRole("button", { name: "Zutat hinzufügen" }).click();
  await expect(item(page, 2).getByLabel("Produkt")).toBeFocused();
  await item(page, 2).getByLabel("Produkt").selectOption({ label: "Hafermilch" });
  await item(page, 2).getByLabel("Menge in ml").fill("300");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();

  const link = recipes(page).getByRole("link", { name: "Porridge" });
  await expect(link).toHaveAccessibleDescription("2 Zutaten, mindestens 148 kcal je Portion");
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "Rezept ändern" })).toBeVisible();
  await expect(page.getByLabel("Portionen", { exact: true })).toHaveValue("2");
  await expect(item(page, 1).getByLabel("Produkt")).toHaveValue("keep");
  await expect(item(page, 2).getByLabel("Menge in ml")).toHaveValue("300");
  await page.getByRole("button", { name: "Zutat 2 entfernen" }).click();
  await expect(item(page, 2)).toHaveCount(0);
  await expect(item(page, 1).getByLabel("Produkt")).toBeFocused();
  await page.getByLabel("Portionen", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(recipes(page).getByRole("link", { name: "Porridge" })).toHaveAccessibleDescription("1 Zutat, 296 kcal je Portion");

  // Ein geändertes Produkt ändert das gespeicherte Rezept nicht.
  await own(page).getByRole("link", { name: "Haferflocken" }).click();
  await page.getByLabel("Energie in kcal", { exact: true }).fill("400");
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(recipes(page).getByRole("link", { name: "Porridge" })).toHaveAccessibleDescription("1 Zutat, 296 kcal je Portion");

  await recipes(page).getByRole("link", { name: "Porridge" }).click();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("„Porridge“ löschen? Das lässt sich nicht rückgängig machen.");
    void dialog.accept();
  });
  await page.getByRole("button", { name: "Rezept löschen" }).click();
  await expect(recipes(page).getByRole("heading", { name: "Noch keine Rezepte" })).toBeVisible();
});

test("eintragen: eine Zeile je Rezept, aufgeklappt die Zutaten, ändern, löschen und alles löschen", async ({ page }) => {
  await open(page);
  await porridge(page);
  await day(page).getByRole("button", { name: "250 ml", exact: true }).click();
  await expect(day(page).getByRole("status").filter({ hasText: "250 ml Wasser eingetragen." })).toBeVisible();

  const toggle = recipes(page).getByRole("button", { name: "Porridge eintragen" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(recipes(page).getByLabel("Portionen")).toHaveValue("1");
  await eat(page, "0,25");
  await expect(recipes(page).getByLabel("Portionen")).toHaveAttribute("aria-invalid", "true");
  await eat(page, "1,5");
  await expect(recipes(page).getByRole("status")).toHaveText("1,5 Portionen „Porridge“ eingetragen.");

  await expect(entries(page).getByRole("listitem")).toHaveCount(2);
  const group = entries(page).getByRole("button", { name: /Porridge/ });
  await expect(group).toContainText("2 Zutaten, mindestens 222 kcal");
  await expect(total(page, "Energie")).toContainText("mindestens 222 kcal");
  await expect(total(page, "Energie")).toContainText("1 Eintrag ohne Angabe");
  await expect(total(page, "Wasser")).toContainText("250 ml");

  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "true");
  const parts = entries(page).getByRole("list", { name: "Zutaten von Porridge" });
  await expect(parts.getByRole("listitem")).toHaveCount(2);
  await expect(parts.getByRole("button", { name: /Haferflocken/ })).toContainText("60 g, 222 kcal");
  await expect(parts.getByRole("button", { name: /Hafermilch/ })).toContainText("225 ml, kcal: keine Angabe");

  const oats = parts.getByRole("button", { name: /Haferflocken/ });
  await oats.click();
  await parts.getByLabel("Menge in g").fill("100");
  await parts.getByRole("button", { name: "Speichern" }).click();
  await expect(oats).toContainText("100 g, 370 kcal");
  await expect(oats).toBeFocused();
  await expect(group).toContainText("2 Zutaten, mindestens 370 kcal");

  await parts.getByRole("button", { name: /Hafermilch/ }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await parts.getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(day(page).getByRole("status").filter({ hasText: "„Hafermilch“ gelöscht." })).toBeVisible();
  await expect(day(page).getByRole("heading", { name: "Einträge" })).toBeFocused();
  await expect(group).toContainText("1 Zutat, 370 kcal");

  page.once("dialog", (dialog) => void dialog.dismiss());
  await entries(page).getByRole("button", { name: "Alles löschen" }).click();
  await expect(group).toBeVisible();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("„Porridge“ löschen? Das lässt sich nicht rückgängig machen.");
    void dialog.accept();
  });
  await entries(page).getByRole("button", { name: "Alles löschen" }).click();
  await expect(day(page).getByRole("status").filter({ hasText: "„Porridge“ gelöscht." })).toBeVisible();
  await expect(day(page).getByRole("heading", { name: "Einträge" })).toBeFocused();
  await expect(entries(page).getByRole("listitem")).toHaveCount(1);
  await expect(total(page, "Energie")).toContainText("0 kcal");
});

test("die Zutaten eines Rezepts stehen nicht einzeln unter „Zuletzt gegessen“", async ({ page }) => {
  await open(page);
  await porridge(page);
  await eat(page, "1");
  await expect(entries(page)).toContainText("Porridge");
  await page.goto(PATH);
  await expect(entries(page)).toContainText("Porridge");
  await expect(page.getByRole("list", { name: "Zuletzt gegessen" })).toHaveCount(0);
});

test("Einkaufsliste: hinzufügen, abhaken, Abgehaktes unten und entfernen, ein Rezept auf die Liste", async ({ page }) => {
  await open(page);
  await porridge(page);
  await recipes(page).getByRole("button", { name: "Porridge eintragen" }).click();
  await recipes(page).getByLabel("Portionen").fill("4");
  await recipes(page).getByRole("button", { name: "Auf die Einkaufsliste" }).click();
  await expect(recipes(page).getByRole("status")).toHaveText("4 Portionen „Porridge“ auf der Einkaufsliste.");
  await expect(entries(page)).toHaveCount(0);

  await recipes(page).getByRole("link", { name: "Einkaufsliste" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Einkaufsliste" })).toBeVisible();
  await expect(shopping(page).getByRole("listitem")).toHaveText(["Haferflocken160 g", "Hafermilch600 ml"]);
  await expect(page.getByRole("button", { name: "Abgehaktes entfernen" })).toHaveCount(0);

  const field = page.getByLabel("Was fehlt?");
  await page.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill("Äpfel");
  await field.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "„Äpfel“ hinzugefügt." })).toBeVisible();
  await expect(field).toHaveValue("");
  await expect(shopping(page).getByRole("listitem")).toHaveCount(3);

  const oats = shopping(page).getByRole("checkbox", { name: /Haferflocken/ });
  await oats.check();
  await expect(oats).toBeChecked();
  await expect(shopping(page).getByRole("listitem").last()).toContainText("Haferflocken");
  await page.reload();
  await expect(shopping(page).getByRole("checkbox", { name: /Haferflocken/ })).toBeChecked();
  await expect(shopping(page).getByRole("listitem").last()).toContainText("Haferflocken");

  await page.getByRole("button", { name: "Abgehaktes entfernen" }).click();
  await expect(shopping(page).getByRole("listitem")).toHaveText(["Hafermilch600 ml", "Äpfel"]);
  await expect(page.getByRole("button", { name: "Abgehaktes entfernen" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Auf der Liste" })).toBeFocused();
  await page.getByRole("link", { name: "Zurück zu Ernährung" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ernährung" })).toBeVisible();
});

test("ohne Internet springt der Haken zurück, und eine Meldung sagt es", async ({ page, context }) => {
  await open(page);
  await page.goto(`${PATH}/einkauf`);
  await page.getByLabel("Was fehlt?").fill("Brot");
  await page.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(shopping(page).getByRole("listitem")).toHaveCount(1);
  await context.setOffline(true);
  await shopping(page).getByRole("checkbox", { name: "Brot" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Keine Verbindung.");
  await expect(shopping(page).getByRole("checkbox", { name: "Brot" })).not.toBeChecked();
  await context.setOffline(false);
});

test("geht die Antwort beim Eintragen verloren: derselbe Versuch bleibt ein Eintrag", async ({ page }) => {
  await open(page);
  await porridge(page);
  let lost = 0;
  await page.route(`**${PATH}`, async (route) => {
    if (route.request().method() !== "POST" || lost > 0) return route.continue();
    lost++;
    await route.fetch(); // Der Server speichert noch, aber die App erfährt es nicht.
    await route.abort();
  });
  await eat(page, "1");
  await expect(recipes(page).getByRole("alert")).toBeVisible();
  // Gescheitert ist der Knopf, nicht das Feld.
  await expect(recipes(page).getByLabel("Portionen")).not.toHaveAttribute("aria-invalid", "true");
  // Auch nach dem Zu- und Aufklappen ist es noch derselbe Versuch.
  await recipes(page).getByRole("button", { name: "Porridge eintragen" }).click();
  await expect(recipes(page).getByLabel("Portionen")).toHaveCount(0);
  await eat(page, "1");
  await expect(recipes(page).getByRole("status")).toHaveText("1 Portion „Porridge“ eingetragen.");
  await expect(recipes(page).getByRole("alert")).toHaveCount(0);
  await expect(entries(page).getByRole("listitem")).toHaveCount(1);
  await expect(entries(page).getByRole("button", { name: /Porridge/ })).toContainText("2 Zutaten, mindestens 148 kcal");

  // Eine andere Menge ist ein neuer Eintrag.
  await eat(page, "2");
  await expect(recipes(page).getByRole("status")).toHaveText("2 Portionen „Porridge“ eingetragen.");
  await expect(entries(page).getByRole("listitem")).toHaveCount(2);
});

test("geht die Antwort beim Ändern verloren: ein zweites Speichern vertauscht keine Zutaten", async ({ page }) => {
  await open(page);
  await porridge(page);
  await createFood(page, { Name: "Salz", "Energie in kcal": "0" });
  await recipes(page).getByRole("link", { name: "Porridge" }).click();
  await page.getByRole("button", { name: "Zutat 1 entfernen" }).click();
  await page.getByRole("button", { name: "Zutat hinzufügen" }).click();
  await item(page, 2).getByLabel("Produkt").selectOption({ label: "Salz" });
  await item(page, 2).getByLabel(/^Menge/).fill("2");
  let lost = 0;
  await page.route(`**${PATH}/rezept/*`, async (route) => {
    if (route.request().method() !== "POST" || lost > 0) return route.continue();
    lost++;
    await route.fetch({ maxRedirects: 0 }); // Der Server speichert noch, aber die App erfährt es nicht.
    await route.abort();
  });
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Keine Verbindung.");
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ernährung" })).toBeVisible();
  expect(lost).toBe(1);
  await recipes(page).getByRole("link", { name: "Porridge" }).click();
  await expect(page.getByRole("group", { name: /^Zutat \d/ })).toHaveCount(2);
  await expect(item(page, 1).getByLabel("Produkt").locator("option:checked")).toHaveText("Hafermilch (wie gespeichert)");
  await expect(item(page, 1).getByLabel("Menge in ml")).toHaveValue("300");
  await expect(item(page, 2).getByLabel("Produkt").locator("option:checked")).toHaveText("Salz (wie gespeichert)");
  await expect(item(page, 2).getByLabel("Menge in g")).toHaveValue("2");
});

test("das zweite Konto sieht keine fremden Rezepte und keine fremde Einkaufsliste", async ({ page, browser, baseURL }) => {
  await open(page);
  await porridge(page);
  await recipes(page).getByRole("button", { name: "Porridge eintragen" }).click();
  await recipes(page).getByRole("button", { name: "Auf die Einkaufsliste" }).click();
  await expect(recipes(page).getByRole("status")).toBeVisible();
  await recipes(page).getByRole("link", { name: "Porridge" }).click();
  const address = page.url();

  const other = await (await browser.newContext({ baseURL })).newPage();
  await open(other);
  await expect(recipes(other).getByRole("heading", { name: "Noch keine Rezepte" })).toBeVisible();
  await other.goto(address);
  await expect(other.getByRole("heading", { level: 1, name: "Rezept ändern" })).toBeHidden();
  await expect(other.getByText("Porridge")).toHaveCount(0);
  await other.goto(`${PATH}/einkauf`);
  await expect(other.getByRole("heading", { name: "Die Liste ist leer" })).toBeVisible();
  await expect(other.getByText("Haferflocken")).toHaveCount(0);
  await other.context().close();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar und bei größter Schrift ohne Überlauf: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page);
    await createFoods(page);
    await createRecipe(page, "Gemüsesuppe mit sehr langem Namen", "4", [["Haferflocken", "120"], ["Hafermilch", "800"]]);
    await eat(page, "1", "Gemüsesuppe mit sehr langem Namen");
    await expect(recipes(page).getByRole("status")).toBeVisible();
    await entries(page).getByRole("button", { name: /Gemüsesuppe/ }).click();
    await expectReadable(page, 30);
    await page.addStyleTag({ content: LARGEST });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

    await page.goto(`${PATH}/rezept`);
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
    await expectReadable(page, 8);
    await page.addStyleTag({ content: LARGEST });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

    await page.goto(`${PATH}/einkauf`);
    await page.getByLabel("Was fehlt?").fill("Haferflocken aus dem Bioladen um die Ecke");
    await page.getByRole("button", { name: "Hinzufügen" }).click();
    await shopping(page).getByRole("checkbox").first().check();
    await expect(page.getByRole("button", { name: "Abgehaktes entfernen" })).toBeVisible();
    await expectReadable(page, 5);
    await page.addStyleTag({ content: LARGEST });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("Tippflächen sind groß genug", async ({ page, isMobile }) => {
  test.skip(!isMobile, "gilt für Finger");
  await open(page);
  await porridge(page);
  await recipes(page).getByRole("button", { name: "Porridge eintragen" }).click();
  const targets = [
    recipes(page).getByRole("link", { name: "Porridge" }), recipes(page).getByRole("button", { name: "Porridge eintragen" }),
    recipes(page).getByRole("button", { name: "Eintragen", exact: true }), recipes(page).getByRole("button", { name: "Auf die Einkaufsliste" }),
  ];
  for (const target of targets) {
    const box = (await target.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await page.goto(`${PATH}/einkauf`);
  await page.getByLabel("Was fehlt?").fill("Brot");
  await page.getByRole("button", { name: "Hinzufügen" }).click();
  const row = (await shopping(page).getByRole("listitem").first().locator("label").boundingBox())!;
  expect(row.height).toBeGreaterThanOrEqual(44);
});
