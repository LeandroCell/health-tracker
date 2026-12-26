import { type Page, expect, test } from "@playwright/test";
import { expectReadable, signIn } from "../support/konto";

// Suche nach Namen. Grundlebensmittel stammen aus der amtlichen Liste, Marken sind erfunden, siehe searchFoods() in tests/support/anmeldung-server.mjs.
const PATH = "/eintragen/ernaehrung";
const LARGEST = "html { font-size: 51px !important; }";

const finder = (page: Page) => page.getByRole("region", { name: "Was gab es?" });
const field = (page: Page) => finder(page).getByRole("searchbox", { name: "Lebensmittel suchen" });
const hits = (page: Page, name: string) => finder(page).getByRole("list", { name, exact: true });
const day = (page: Page, name = "Heute") => page.getByRole("region", { name, exact: true });
const entries = (page: Page, name?: string) => day(page, name).getByRole("group", { name: "Einträge" });
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const energy = (page: Page, name: string) => sheet(page, name).getByRole("group", { name: "Energie" });

async function open(page: Page) {
  await signIn(page);
  await page.goto(PATH);
  await expect(field(page)).toBeEnabled();
}

test("Grundlebensmittel suchen, Menge wählen und eintragen", async ({ page }) => {
  await open(page);
  await field(page).fill("hähnchenbrustfilet");
  await hits(page, "Grundlebensmittel").getByRole("button", { name: /^Hähnchen Brustfilet, roh/ }).click();
  const name = "Hähnchen Brustfilet, roh";
  const per100 = Number((await energy(page, name).innerText()).match(/\d+/)![0]);
  expect(per100).toBeGreaterThan(80);
  await sheet(page, name).getByLabel("Menge in g").fill("200");
  await expect.poll(async () => Math.abs(Number((await energy(page, name).innerText()).match(/\d+/)![0]) - 2 * per100)).toBeLessThanOrEqual(1);
  await expect(sheet(page, name).getByRole("slider")).toHaveValue("200");
  await sheet(page, name).getByRole("slider").fill("150");
  await expect(sheet(page, name).getByLabel("Menge in g")).toHaveValue("150");
  await sheet(page, name).getByRole("radio", { name: "Mittag", exact: true }).check();
  await sheet(page, name).getByRole("button", { name: "Eintragen" }).dblclick();
  await expect(sheet(page, name)).toBeHidden();
  await expect(finder(page).getByRole("status").filter({ hasText: `150 g „${name}“ eingetragen.` })).toBeVisible();
  await expect(day(page).getByRole("list", { name: "Mittag" }).getByRole("button", { name: /Hähnchen Brustfilet/ })).toContainText("150 g");
  await expect(entries(page).getByRole("listitem")).toHaveCount(1);
});

test("Marken kommen dazu, mit Kalorien zuerst, und zählen mit den genauen Werten", async ({ page }) => {
  const addresses: string[] = [];
  page.on("request", (request) => addresses.push(request.url()));
  await open(page);
  await field(page).fill("Haferkekse");
  const rows = hits(page, "Marken").getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Musterbäckerei, 450 kcal je 100 g");
  await expect(rows.last()).toContainText("<img src=x onerror=alert(1)>Kekse");
  await expect(page.getByRole("main").locator("img, b")).toHaveCount(0);
  await rows.first().getByRole("button").click();
  await expect(energy(page, "Haferkekse")).toHaveText("452 kcal");
  await sheet(page, "Haferkekse").getByRole("button", { name: "Eintragen" }).click();
  await expect(entries(page).getByRole("button", { name: /Haferkekse/ })).toContainText("100 g, 452 kcal");
  // Was jemand sucht, steht in keiner Adresse.
  expect(addresses.filter((url) => /haferkekse|2001234567893/i.test(decodeURIComponent(url)))).toEqual([]);
});

test("gibt es in Deutschland nichts, sucht es weltweit", async ({ page }) => {
  await open(page);
  await field(page).fill("Weltkekse");
  await expect(hits(page, "Marken").getByRole("listitem")).toContainText(["Fernweh, 452 kcal"]);
});

test("falsch geschrieben: Ähnliches kommt trotzdem und steht als ähnlich da", async ({ page }) => {
  await open(page);
  await field(page).fill("Haverkeks");
  await expect(hits(page, "Marken").getByRole("listitem")).toContainText(["Haferkekse"]);
  await expect(finder(page)).toContainText("„Haverkeks“ gibt es so nicht. Das hier ist ähnlich:");
  await field(page).fill("spageti");
  await expect(hits(page, "Grundlebensmittel").getByRole("listitem").first()).toContainText("Teigwaren eifrei, gekocht");
});

test("nichts gefunden, Störung und leeren", async ({ page }) => {
  await open(page);
  await field(page).fill("xqzwvk");
  await expect(finder(page).getByRole("status").filter({ hasText: "Nichts gefunden." })).toBeVisible();
  await field(page).fill("Störung Reis");
  await expect(finder(page)).toContainText("Die Markenprodukte antworten gerade nicht.");
  await finder(page).getByRole("button", { name: "Suche leeren" }).click();
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
  await expect(finder(page)).not.toContainText("antworten gerade nicht");
});

test("ohne Internet findet die Suche Grundlebensmittel weiter, Eintragen meldet sich und klappt danach genau einmal", async ({ page, context }) => {
  await open(page);
  await field(page).fill("banane");
  await expect(hits(page, "Grundlebensmittel")).toBeVisible();
  await context.setOffline(true);
  await field(page).fill("haferflocken");
  await expect(finder(page)).toContainText("Keine Verbindung.");
  await hits(page, "Grundlebensmittel").getByRole("button", { name: /^Hafer Flocken/ }).first().click();
  const [name] = ["Hafer Flocken"];
  await sheet(page, name).getByRole("button", { name: "Eintragen" }).click();
  await expect(sheet(page, name).getByRole("alert")).toContainText("Keine Verbindung");
  await context.setOffline(false);
  await sheet(page, name).getByRole("button", { name: "Eintragen" }).click();
  await expect(sheet(page, name)).toBeHidden();
  await expect(entries(page).getByRole("listitem")).toHaveCount(1);
});

test("zuletzt Gegessenes steht ohne Suche bereit, mit der letzten Menge, und nur im eigenen Konto", async ({ page, browser, baseURL }) => {
  await open(page);
  await expect(hits(page, "Zuletzt gegessen")).toHaveCount(0);
  await field(page).fill("haferflocken");
  await hits(page, "Grundlebensmittel").getByRole("button", { name: /^Hafer Flocken/ }).first().click();
  await sheet(page, "Hafer Flocken").getByLabel("Menge in g").fill("65");
  await sheet(page, "Hafer Flocken").getByRole("button", { name: "Eintragen" }).click();
  await expect(sheet(page, "Hafer Flocken")).toBeHidden();
  await page.goto(PATH);
  await hits(page, "Zuletzt gegessen").getByRole("button", { name: /^Hafer Flocken/ }).click();
  await expect(sheet(page, "Hafer Flocken").getByLabel("Menge in g")).toHaveValue("65");
  await sheet(page, "Hafer Flocken").getByRole("button", { name: "Eintragen" }).click();
  await expect(entries(page).getByRole("listitem")).toHaveCount(2);
  await expect(hits(page, "Zuletzt gegessen").getByRole("listitem")).toHaveCount(1);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await open(other);
  await expect(hits(other, "Zuletzt gegessen")).toHaveCount(0);
  await other.context().close();
});

test("am Tag davor landet der Eintrag dort", async ({ page }) => {
  await open(page);
  await day(page).getByRole("link", { name: "Voriger Tag" }).click();
  await expect(day(page, "Gestern")).toBeVisible();
  await field(page).fill("banane");
  await hits(page, "Grundlebensmittel").getByRole("button").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Abend" }).check();
  await dialog.getByRole("button", { name: "Eintragen" }).click();
  await expect(day(page, "Gestern").getByRole("list", { name: "Abend" }).getByRole("listitem")).toHaveCount(1);
  await page.goto(PATH);
  await expect(day(page).getByText("Noch nichts eingetragen.")).toBeVisible();
});

test("eine unmögliche Menge wird nicht gesendet", async ({ page }) => {
  await open(page);
  await field(page).fill("banane");
  await hits(page, "Grundlebensmittel").getByRole("button").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Menge in g/).fill("0");
  await dialog.getByRole("button", { name: "Eintragen" }).click();
  await expect(dialog.getByLabel(/^Menge in g/)).toHaveAttribute("aria-invalid", "true");
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(entries(page)).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar, große Tippflächen und bei größter Schrift ohne Überlauf: ${colorScheme}`, async ({ page, isMobile }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page);
    await field(page).fill("Haferkekse");
    await expect(hits(page, "Marken")).toBeVisible();
    await expectReadable(page, 12);
    const row = hits(page, "Marken").getByRole("button").first();
    if (isMobile) for (const target of [field(page), row, finder(page).getByRole("button", { name: "Suche leeren" })]) {
      const box = (await target.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    await row.click();
    await expect(energy(page, "Haferkekse")).toHaveText("452 kcal");
    await expectReadable(page, 12);
    await page.addStyleTag({ content: LARGEST });
    const over = () => page.evaluate(() => [document.documentElement, document.querySelector("dialog[open]")].map((part) => (part ? part.scrollWidth - part.clientWidth : 0)));
    for (const width of await over()) expect(width).toBeLessThanOrEqual(0);
  });
}
