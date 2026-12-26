import { type Page, expect, test } from "@playwright/test";
import { expectReadable, problem, setBroken, signIn } from "../support/konto";

const entries = (page: Page) => page.getByRole("list", { name: "Letzte Einträge" }).getByRole("listitem");
const choice = (page: Page, group: string, name: string | RegExp) => page.getByRole("group", { name: group }).getByRole("button", { name });
const save = (page: Page) => page.getByRole("button", { name: "Speichern", exact: true });

async function openDiary(page: Page) {
  const email = await signIn(page);
  await page.getByRole("link", { name: "Zum Tagebuch" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tagebuch" })).toBeVisible();
  return email;
}

async function writeNote(page: Page, text: string) {
  await page.getByLabel("Notiz").fill(text);
  await save(page).click();
  await expect(entries(page).filter({ hasText: text })).toHaveCount(1);
}

async function addField(page: Page, name: string, type: string) {
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: type }).click();
  await page.getByRole("button", { name: "Feld anlegen" }).click();
  await expect(page.getByText(`„${name}“ ist angelegt.`)).toBeVisible();
}

test("Gläser zählen mit Plus und Minus, nie unter null", async ({ page }) => {
  await openDiary(page);
  const glasses = page.getByLabel("Alkohol in Gläsern");
  await page.getByRole("button", { name: "Ein Glas mehr" }).click();
  await page.getByRole("button", { name: "Ein Glas mehr" }).click();
  await expect(glasses).toHaveValue("2");
  for (let count = 0; count < 3; count++) await page.getByRole("button", { name: "Ein Glas weniger" }).click();
  await expect(glasses).toHaveValue("0");
});

test("das Blatt zeichnet die Tropfen und kommt danach zur Ruhe, bei weniger Bewegung steht es gleich still", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "WebKit in Playwright unter Windows hat keine Grafikkarte");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDiary(page);
  const canvas = page.getByRole("main").locator("canvas");
  const picture = async () => (await canvas.screenshot()).toString("base64");
  await expect(canvas).toHaveAttribute("data-drawn", "");
  const blank = await picture();
  await choice(page, "Stimmung", "5, sehr gut").click();
  await expect.poll(async () => (await picture()) !== blank).toBe(true);
  const calm = await picture();
  await page.waitForTimeout(500);
  expect(await picture()).toBe(calm);
  expect(errors).toEqual([]);
});

test("ohne Grafikkarte liegen die Tropfen als Bild auf dem Blatt", async ({ page }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await openDiary(page);
  await choice(page, "Stimmung", "5, sehr gut").click();
  await expect(page.getByRole("main").locator("canvas + svg path")).toHaveCount(1);
});

test("Marken rechnen ihr Koffein dazu", async ({ page }) => {
  await openDiary(page);
  const drinks = page.getByRole("group", { name: "Koffein dazurechnen, ungefähre Werte" });
  let sum = 0;
  for (const [name, amount] of [["LevlUp 8 g", 200], ["Monster 0,5 l", 160], ["Red Bull 0,25 l", 80], ["Kong Strong 0,33 l", 106], ["Kong Strong 0,5 l", 160], ["Effect 0,33 l", 106]] as const) {
    await drinks.getByRole("button", { name: `${name} +${amount}`, exact: true }).click();
    sum += amount;
    await expect(page.getByLabel("Koffein in mg")).toHaveValue(String(sum));
  }
});

test("Eintrag anlegen, ändern und löschen", async ({ page }) => {
  await openDiary(page);
  await expect(page.getByText("Noch kein Eintrag.")).toBeVisible();
  await choice(page, "Stimmung", "4, gut").click();
  await choice(page, "Stress", "2, wenig").click();
  await page.getByRole("button", { name: "Kaffee +90" }).click();
  await page.getByRole("button", { name: "Espresso +80" }).click();
  await page.getByLabel("Alkohol in Gläsern").fill("0,5");
  await page.getByLabel("Notiz").fill("Zeile 1\nZeile 2");
  await save(page).click();

  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await expect(entries(page)).toHaveCount(1);
  for (const text of ["Stimmung gut", "Stress wenig", "Koffein 170 mg", "Alkohol 0,5 Gläser", "Zeile 1"]) await expect(entries(page)).toContainText(text);
  await expect(entries(page)).not.toContainText("Energie");
  await expect(page.getByLabel("Notiz")).toHaveValue("");
  await expect(choice(page, "Stimmung", "4, gut")).toHaveAttribute("aria-pressed", "false");

  await entries(page).getByRole("link", { name: /ändern/ }).click();
  await expect(page.getByLabel("Koffein in mg")).toHaveValue("170");
  await expect(page.getByLabel("Alkohol in Gläsern")).toHaveValue("0,5");
  await choice(page, "Stimmung", "4, gut").click(); // Zweiter Druck nimmt die Auswahl zurück.
  await choice(page, "Energie", "5, sehr hoch").click();
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(page).toHaveURL("/tagebuch");
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page)).toContainText("Energie sehr hoch");
  await expect(entries(page)).not.toContainText("Stimmung");

  await entries(page).getByRole("link", { name: /ändern/ }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Eintrag löschen" }).click();
  await expect(page).toHaveURL(/tagebuch\/.+/);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Eintrag löschen" }).click();
  await expect(page.getByText("Noch kein Eintrag.")).toBeVisible();
});

test("leere und unmögliche Eingaben werden erklärt, nichts geht verloren", async ({ page }) => {
  await openDiary(page);
  await save(page).click();
  await expect(problem(page)).toHaveText("Trag mindestens einen Wert ein.");
  await page.getByLabel("Notiz").fill("bleibt stehen");
  await page.getByLabel("Koffein in mg").fill("9000");
  await save(page).click();
  await expect(problem(page)).toContainText("von 0 bis 2.000");
  await expect(page.getByLabel("Notiz")).toHaveValue("bleibt stehen");
  await expect(page.getByText("Noch kein Eintrag.")).toBeVisible();
});

test("geht die Antwort verloren, legt der zweite Versuch nichts doppelt an und übernimmt Änderungen", async ({ page }) => {
  await openDiary(page);
  await page.getByLabel("Notiz").fill("einmal");
  await page.route("**/tagebuch", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await save(page).click();
  await expect(problem(page)).toContainText("Keine Verbindung");
  await page.unroute("**/tagebuch");
  await page.getByLabel("Notiz").fill("einmal, ergänzt");
  await save(page).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page)).toContainText("einmal, ergänzt");
  // Danach entsteht wieder ein neuer Eintrag.
  await writeNote(page, "zweiter");
  await expect(entries(page)).toHaveCount(2);
});

test("solange die Seite lädt, lässt sich nichts eintippen, das danach verloren ginge", async ({ page }) => {
  await openDiary(page);
  let load = () => {};
  const loaded = new Promise<void>((resolve) => (load = resolve));
  await page.route(/\.js(\?|$)/, async (route) => {
    await loaded;
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await expect(page.getByLabel("Notiz")).toBeDisabled();
  load();
  await expect(page.getByLabel("Notiz")).toBeEnabled();
});

test("ohne Internet und bei einer Störung bleiben die Eingaben stehen", async ({ page, context, request }) => {
  const email = await openDiary(page);
  await page.getByLabel("Notiz").fill("Entwurf");
  await context.setOffline(true);
  await save(page).click();
  await expect(problem(page)).toContainText("Keine Verbindung");
  await context.setOffline(false);
  await setBroken(request, email, true);
  await save(page).click();
  await expect(problem(page)).toContainText("Das hat nicht geklappt");
  await expect(page.getByLabel("Notiz")).toHaveValue("Entwurf");
  await setBroken(request, email, false);
  await save(page).click();
  await expect(entries(page)).toHaveCount(1);
});

test("der andere sieht keine Einträge und Felder und kann keine öffnen", async ({ page, browser, baseURL }) => {
  await openDiary(page);
  await page.getByRole("link", { name: "Eigene Felder" }).click();
  await addField(page, "Sauna", "Ja oder Nein");
  await page.getByRole("link", { name: "Zurück zu Tagebuch" }).click();
  await writeNote(page, "nur für mich");
  const address = (await entries(page).getByRole("link").getAttribute("href"))!;

  const other = await (await browser.newContext({ baseURL })).newPage();
  await openDiary(other);
  await expect(other.getByText("Noch kein Eintrag.")).toBeVisible();
  await expect(other.getByRole("group", { name: "Sauna" })).toBeHidden();
  expect((await other.goto(address))!.status()).toBe(404);
  await expect(other.getByText("nur für mich")).toBeHidden();
  await other.context().close();
});

test("ohne Anmeldung führt jede Seite und das Speichern zur Anmeldung", async ({ page, context }) => {
  await openDiary(page);
  await page.getByLabel("Notiz").fill("x");
  await context.clearCookies();
  await save(page).click();
  await expect(page).toHaveURL("/anmelden");
  for (const path of ["/tagebuch", "/tagebuch/felder", "/tagebuch/00000000-0000-4000-8000-000000000000"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/anmelden");
  }
});

test("unbekannte Einträge ergeben 404", async ({ page }) => {
  await openDiary(page);
  for (const id of ["quatsch", "00000000-0000-4000-8000-000000000000"]) expect((await page.goto(`/tagebuch/${id}`))!.status()).toBe(404);
});

test("eigene Felder anlegen, benutzen und entfernen: alte Einträge behalten den Wert", async ({ page }) => {
  await openDiary(page);
  await page.getByRole("link", { name: "Eigene Felder" }).click();
  await addField(page, "Sauna", "Ja oder Nein");
  await addField(page, "Bildschirmzeit", "Zahl");
  await page.getByLabel("Name").fill("sauna");
  await page.getByRole("button", { name: "Feld anlegen" }).click();
  await expect(problem(page)).toContainText("gibt es schon");

  await page.getByRole("link", { name: "Zurück zu Tagebuch" }).click();
  await choice(page, "Sauna", "Nein").click();
  await page.getByLabel("Bildschirmzeit").fill("2,5");
  await save(page).click();
  await expect(entries(page)).toContainText("Sauna nein");
  await expect(entries(page)).toContainText("Bildschirmzeit 2,5");

  await page.getByRole("link", { name: "Eigene Felder" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Sauna entfernen" }).click();
  await expect(page.getByText("„Sauna“ ist entfernt.")).toBeFocused();
  await page.getByRole("link", { name: "Zurück zu Tagebuch" }).click();
  await expect(page.getByRole("group", { name: "Sauna" })).toBeHidden();
  await expect(entries(page)).toContainText("Sauna nein");
  await entries(page).getByRole("link", { name: /ändern/ }).click();
  await expect(choice(page, "Sauna", "Nein")).toHaveAttribute("aria-pressed", "true");
});

test("mehr als zehn eigene Felder gehen nicht", async ({ page }) => {
  await openDiary(page);
  await page.getByRole("link", { name: "Eigene Felder" }).click();
  for (let count = 1; count <= 10; count++) await addField(page, `Feld ${count}.`, "Zahl");
  await page.getByLabel("Name").fill("Feld 11");
  await page.getByRole("button", { name: "Feld anlegen" }).click();
  await expect(problem(page)).toContainText("Mehr als 10");
});

test.describe("auf Reisen", () => {
  test.use({ timezoneId: "America/New_York" });
  test("die Uhrzeit gilt am Ort des Eintrags und bleibt beim Ändern so", async ({ page, browser, baseURL }) => {
    const email = await openDiary(page);
    await page.getByRole("button", { name: "Andere Zeit wählen" }).click();
    await page.getByLabel("Zeitpunkt").fill("2026-01-14T23:30");
    await writeNote(page, "New York");
    await expect(entries(page)).toContainText("Mittwoch, 14. Januar");
    await expect(entries(page)).toContainText("23:30");

    const home = await (await browser.newContext({ baseURL, timezoneId: "Europe/Berlin" })).newPage();
    await signIn(home, email);
    await home.goto("/tagebuch");
    await entries(home).getByRole("link", { name: /ändern/ }).click();
    await expect(home.getByLabel("Zeitpunkt")).toHaveValue("2026-01-14T23:30");
    await home.getByLabel("Notiz").fill("New York, ergänzt");
    await home.getByRole("button", { name: "Änderungen speichern" }).click();
    await expect(entries(home)).toContainText("23:30");
    await expect(entries(home).getByRole("link", { name: "Eintrag vom 14.01.2026, 23:30 ändern" })).toBeVisible();
    await home.context().close();
  });
});

test("während des Speicherns ändert sich nichts, danach entsteht ein neuer Eintrag", async ({ page }) => {
  await openDiary(page);
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/tagebuch", async (route) => {
    if (route.request().method() === "POST") await waiting;
    await route.continue();
  });
  await page.getByLabel("Notiz").fill("Erster Eintrag");
  await save(page).click();
  await expect(save(page)).toHaveAttribute("aria-disabled", "true");
  await page.getByLabel("Notiz").focus();
  await page.keyboard.type(" und mehr");
  await choice(page, "Stimmung", "4, gut").click();
  await page.getByRole("button", { name: "Kaffee +90" }).click();
  await expect(page.getByLabel("Notiz")).toHaveValue("Erster Eintrag");
  answer();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await expect(page.getByLabel("Notiz")).toHaveValue("");
  await expect(page.getByLabel("Koffein in mg")).toHaveValue("");
  await writeNote(page, "Zweiter Eintrag");
  await expect(entries(page)).toHaveCount(2);
});

test("wer während des Speicherns die Seite verlässt, findet danach keinen alten Entwurf", async ({ page }) => {
  await openDiary(page);
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/tagebuch", async (route) => {
    if (route.request().method() === "POST") await waiting;
    await route.continue();
  });
  await page.getByLabel("Notiz").fill("Erster Eintrag");
  await save(page).click();
  await page.getByRole("link", { name: "Eigene Felder" }).click();
  answer();
  await expect(page.getByRole("heading", { level: 1, name: "Eigene Felder" })).toBeVisible();
  await page.getByRole("link", { name: "Zurück zu Tagebuch" }).click();
  await expect(entries(page)).toHaveCount(1);
  await expect(page.getByLabel("Notiz")).toHaveValue("");
});

test("eine zu lange Notiz wird erklärt und nicht abgeschnitten", async ({ page }) => {
  await openDiary(page);
  await page.getByLabel("Notiz").fill("x".repeat(2001));
  await save(page).click();
  await expect(problem(page)).toContainText("Die Notiz ist zu lang");
  await expect(page.getByLabel("Notiz")).toHaveValue("x".repeat(2001));
});

test("ein Entwurf übersteht den Weg zu den eigenen Feldern, aber nicht den Wechsel des Kontos", async ({ page }) => {
  await openDiary(page);
  await page.getByLabel("Notiz").fill("Entwurf");
  await page.getByRole("link", { name: "Eigene Felder" }).click();
  await addField(page, "Sauna", "Ja oder Nein");
  await page.getByRole("link", { name: "Zurück zu Tagebuch" }).click();
  await expect(page.getByLabel("Notiz")).toHaveValue("Entwurf");
  await expect(page.getByRole("group", { name: "Sauna" })).toBeVisible();

  await page.getByRole("link", { name: "Zum Konto" }).click();
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL("/anmelden");
  // Ohne die Seite neu zu laden, denn das würde den Arbeitsspeicher ohnehin leeren.
  await page.getByLabel("E-Mail").fill(`anderes-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Passwort").fill("richtiges-passwort");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByRole("link", { name: "Konto", exact: true }).click();
  await page.getByRole("link", { name: "Zum Tagebuch" }).click();
  await expect(page.getByLabel("Notiz")).toBeEnabled();
  await expect(page.getByLabel("Notiz")).toHaveValue("");
});

test("geht beim Anlegen eines Feldes die Antwort verloren, stimmt die Meldung trotzdem", async ({ page }) => {
  await openDiary(page);
  await page.getByRole("link", { name: "Eigene Felder" }).click();
  await page.route("**/tagebuch/felder", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await page.getByLabel("Name").fill("Sauna");
  await page.getByRole("button", { name: "Feld anlegen" }).click();
  await expect(problem(page)).toContainText("Keine Verbindung");
  await page.unroute("**/tagebuch/felder");
  await page.getByLabel("Name").fill("Kalte Dusche");
  await page.getByRole("button", { name: "Feld anlegen" }).click();
  await expect(problem(page)).toContainText("„Sauna“ wurde schon angelegt");
  await page.getByRole("button", { name: "Feld anlegen" }).click();
  await expect(page.getByText("„Kalte Dusche“ ist angelegt.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Eigene Felder" }).getByRole("listitem")).toHaveCount(2);
});

test("ältere Einträge stehen auf der nächsten Seite", async ({ page }) => {
  test.slow();
  await openDiary(page);
  for (let count = 1; count <= 21; count++) await writeNote(page, `Eintrag Nummer ${count}.`);
  await page.reload();
  await expect(entries(page)).toHaveCount(20);
  await expect(entries(page).first()).toContainText("Nummer 21.");
  const older = page.getByRole("link", { name: "Ältere" });
  await older.focus();
  await page.keyboard.press("Enter");
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page)).toContainText("Nummer 1.");
  await expect(older).toHaveAttribute("aria-disabled", "true");
  await expect(older).toBeFocused();
  await page.getByRole("link", { name: "Neuere" }).click();
  await expect(entries(page)).toHaveCount(20);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Tagebuch ist gut lesbar, passt auf schmale Handys und geht mit der Tastatur: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await openDiary(page);
    await choice(page, "Stimmung", "1, sehr schlecht").focus();
    await page.keyboard.press("Enter");
    await expect(choice(page, "Stimmung", "1, sehr schlecht")).toBeFocused();
    await page.getByRole("button", { name: "Andere Zeit wählen" }).click();
    await expect(page.getByLabel("Zeitpunkt")).toBeVisible();
    await save(page).focus();
    await page.keyboard.press("Enter");
    await expect(entries(page)).toHaveCount(1);
    await expect(save(page)).toBeFocused();
    await choice(page, "Energie", "3, mittel").click();
    await page.getByRole("button", { name: "Andere Zeit wählen" }).click();
    const { width, height } = (await entries(page).getByRole("link").boundingBox())!;
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    await expectReadable(page, 30);
    await entries(page).getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: "Eintrag ändern" })).toBeVisible();
    await expectReadable(page, 25);
    await page.goto("/tagebuch/felder");
    await addField(page, "Bildschirmzeit-in-Stunden-pro-Tag-gesamt", "Zahl");
    await expectReadable(page, 10);
  });
}
