import { type Locator, type Page, expect, test } from "@playwright/test";
import { expectReadable, setBroken, signIn } from "../support/konto";

const PATH = "/eintragen/atemuebung";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const entries = (page: Page) => page.getByRole("list", { name: "Letzte Einträge" }).getByRole("listitem");
const left = (page: Page) => page.getByRole("timer", { name: "Restzeit" });

/** Mit einer Uhr, die der Test vorstellen kann. Gestellt wird nur die im Browser. */
async function openTimer(page: Page) {
  await page.clock.install();
  const email = await signIn(page);
  await page.goto(PATH);
  await expect(button(page, "Starten")).toBeEnabled();
  return email;
}

async function begin(page: Page, minutes: string, kind = "Atemübung") {
  await page.getByRole("radio", { name: kind }).check();
  await page.getByRole("radio", { name: minutes, exact: true }).check();
  await button(page, "Starten").click();
  await expect(left(page)).toBeVisible();
}

test("vom Bereich „Eintragen“ zur fertigen Übung: Sie steht von selbst im Tagebuch", async ({ page }) => {
  await page.clock.install();
  await signIn(page);
  await page.goto("/eintragen");
  await page.getByRole("main").getByRole("link", { name: "Atemübung" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Atemübung" })).toBeVisible();
  await begin(page, "3 Minuten");
  await expect(page.getByText("Einatmen")).toBeVisible();
  await page.clock.runFor(4_500);
  await expect(page.getByText("Ausatmen")).toBeVisible();
  await page.clock.fastForward("03:00");
  await expect(page.getByText("Atemübung, 3 Minuten: steht im Tagebuch.")).toBeVisible();
  await page.getByRole("link", { name: "Zum Tagebuch" }).click();
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page)).toContainText("Atemübung 3 Minuten");
  await expect(entries(page)).not.toContainText("Stimmung");
});

test("nach langer Pause im Hintergrund zählt nur die gewählte Zeit", async ({ page }) => {
  await openTimer(page);
  await begin(page, "5 Minuten", "Meditation");
  await expect(page.getByText("Einatmen")).toBeHidden();
  await page.clock.fastForward("02:00:00");
  await expect(page.getByText("Meditation, 5 Minuten: steht im Tagebuch.")).toBeVisible();
});

test("vorher beenden: volle Minuten speichern oder verwerfen", async ({ page }) => {
  await openTimer(page);
  await begin(page, "10 Minuten");
  await page.clock.fastForward("02:40");
  await button(page, "Beenden").click();
  await expect(page.getByText("2 Minuten Atemübung")).toBeVisible();
  await page.clock.fastForward("30:00"); // Beendet bleibt beendet.
  await expect(page.getByText("2 Minuten Atemübung")).toBeVisible();
  await button(page, "Im Tagebuch speichern").click();
  await expect(page.getByText("Atemübung, 2 Minuten: steht im Tagebuch.")).toBeVisible();

  await begin(page, "10 Minuten");
  await expect(page.getByText("steht im Tagebuch")).toBeHidden();
  await page.clock.fastForward("01:10");
  await button(page, "Beenden").click();
  await button(page, "Verwerfen").click();
  await expect(page.getByText("Verworfen.")).toBeVisible();
  await page.goto("/tagebuch");
  await expect(entries(page)).toHaveCount(1);
});

test("unter einer Minute wird nichts gespeichert", async ({ page }) => {
  await openTimer(page);
  await begin(page, "1 Minute");
  await page.clock.fastForward("00:50");
  await button(page, "Beenden").click();
  await expect(page.getByText("Unter einer Minute wird nichts gespeichert.")).toBeVisible();
  await expect(button(page, "Starten")).toBeVisible();
  await page.goto("/tagebuch");
  await expect(page.getByText("Noch kein Eintrag.")).toBeVisible();
});

test("im Flugmodus bleiben die Minuten stehen und werden danach von selbst gespeichert", async ({ page, context }) => {
  await openTimer(page);
  await begin(page, "1 Minute");
  await context.setOffline(true);
  await page.clock.fastForward("01:00");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Keine Verbindung. Lass diese Seite offen");
  await context.setOffline(false);
  await expect(page.getByText("Atemübung, 1 Minute: steht im Tagebuch.")).toBeVisible();
});

test("ging nur die Antwort verloren, bleibt ein inzwischen geänderter Eintrag, wie er ist", async ({ page }) => {
  await openTimer(page);
  await begin(page, "5 Minuten");
  await page.route(`**${PATH}`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await page.clock.fastForward("05:00");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Keine Verbindung");

  // Ohne die Seite neu zu laden, denn das würde die Übung vergessen.
  await page.getByRole("link", { name: "Konto", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Konto" })).toBeVisible();
  await page.unroute(`**${PATH}`);
  await page.getByRole("link", { name: "Zum Tagebuch" }).click();
  await entries(page).getByRole("link", { name: /ändern/ }).click();
  await page.getByLabel("Atemübung in Minuten").fill("4"); // Gibt es nur beim Ändern, die Notiz auch auf der Seite davor.
  await page.getByLabel("Notiz").fill("hat gut getan");
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(entries(page)).toContainText("hat gut getan");

  await page.getByRole("navigation", { name: "Bereiche" }).getByRole("link", { name: "Eintragen" }).click();
  await page.getByRole("main").getByRole("link", { name: "Atemübung" }).click();
  await expect(page.getByText("steht im Tagebuch.")).toBeVisible();
  await page.goto("/tagebuch");
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page)).toContainText("hat gut getan");
  await expect(entries(page)).toContainText("Atemübung 4 Minuten");
});

test("nach einem gescheiterten Speichern verspricht „Verwerfen“ nicht zu viel", async ({ page, request }) => {
  const email = await openTimer(page);
  await setBroken(request, email, true);
  await begin(page, "1 Minute");
  await page.clock.fastForward("01:00");
  await button(page, "Verwerfen").click();
  await expect(page.getByText("Sieh im Tagebuch nach")).toBeVisible();
});

test("meldet sich in einem zweiten Tab jemand anderes an, landet nichts in dessen Tagebuch", async ({ page, context }) => {
  await openTimer(page);
  await begin(page, "1 Minute");
  const second = await context.newPage();
  await second.goto("/konto");
  await second.getByRole("button", { name: "Abmelden" }).click();
  await expect(second).toHaveURL("/anmelden");
  await signIn(second);
  await page.clock.fastForward("01:00");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("ein anderes Konto");
  await second.goto("/tagebuch");
  await expect(second.getByText("Noch kein Eintrag.")).toBeVisible();
});

test("geht die Uhr des Geräts vor, liegt der Eintrag trotzdem nicht in der Zukunft", async ({ page }) => {
  await openTimer(page);
  await page.clock.fastForward("30:00:00");
  await begin(page, "1 Minute");
  await page.clock.fastForward("01:00");
  await page.getByRole("link", { name: "Zum Tagebuch" }).click();
  const today = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }).format(new Date());
  await expect(entries(page)).toContainText(today);
});

test("der Bildschirm bleibt nur während der Übung an", async ({ page }) => {
  await page.addInitScript(() => {
    const locks = { held: 0 };
    Object.assign(window, { locks });
    Object.defineProperty(navigator, "wakeLock", { value: { request: async () => (locks.held++, { release: async () => void locks.held-- }) } });
  });
  const held = () => page.evaluate(() => (window as unknown as { locks: { held: number } }).locks.held);
  await openTimer(page);
  expect(await held()).toBe(0);
  await begin(page, "5 Minuten");
  await expect.poll(held).toBe(1);
  await button(page, "Beenden").click();
  await expect.poll(held).toBe(0);
});

test("bei einer Störung bleiben die Minuten stehen, danach entsteht genau ein Eintrag", async ({ page, request }) => {
  const email = await openTimer(page);
  await setBroken(request, email, true);
  await begin(page, "1 Minute");
  await page.clock.fastForward("01:00");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Das hat nicht geklappt");
  await setBroken(request, email, false);

  // Der Eintrag kommt an, aber die Antwort geht verloren.
  await page.route(`**${PATH}`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await button(page, "Noch einmal versuchen").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Keine Verbindung");
  await page.unroute(`**${PATH}`);
  await expect(page.getByText("Atemübung, 1 Minute: steht im Tagebuch.")).toBeVisible();
  await page.goto("/tagebuch");
  await expect(entries(page)).toHaveCount(1);
});

test("wer zwischendurch woanders hingeht, findet die laufende Übung wieder", async ({ page }) => {
  await openTimer(page);
  await begin(page, "5 Minuten");
  await page.getByRole("link", { name: "Zurück zu Eintragen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Eintragen" })).toBeVisible();
  await page.clock.fastForward("02:00");
  await page.getByRole("main").getByRole("link", { name: "Atemübung" }).click();
  await expect(left(page)).toHaveText(/^[23]:\d\d$/);
});

test("wer beim Speichern die Seite verlässt, sendet beim Zurückkehren nicht noch einmal", async ({ page }) => {
  await openTimer(page);
  let sent = 0;
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  await page.route(`**${PATH}`, async (route) => {
    if (route.request().method() === "POST") {
      sent++;
      await waiting;
    }
    await route.continue();
  });
  await begin(page, "1 Minute");
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await page.clock.fastForward("01:00");
  await expect(button(page, "Im Tagebuch speichern")).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("link", { name: "Zurück zu Eintragen" }).click();
  answer();
  await saved;
  await expect(page.getByRole("heading", { level: 1, name: "Eintragen" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Atemübung" }).click();
  await expect(button(page, "Starten")).toBeVisible();
  expect(sent).toBe(1);
});

test("ein anderes Konto auf demselben Gerät sieht die laufende Übung nicht", async ({ page }) => {
  await openTimer(page);
  await begin(page, "20 Minuten");
  await page.getByRole("link", { name: "Konto", exact: true }).click();
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL("/anmelden");
  // Ohne die Seite neu zu laden, denn das würde den Arbeitsspeicher ohnehin leeren.
  await page.getByLabel("E-Mail").fill(`anderes-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Passwort").fill("richtiges-passwort");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByRole("navigation", { name: "Bereiche" }).getByRole("link", { name: "Eintragen" }).click();
  await page.getByRole("main").getByRole("link", { name: "Atemübung" }).click();
  await expect(button(page, "Starten")).toBeVisible();
});

test("ohne Anmeldung nicht erreichbar", async ({ page }) => {
  await page.goto(PATH);
  await expect(page).toHaveURL("/anmelden");
});

test("Minuten im Tagebuch berichtigen, nur dort, wo es welche gibt", async ({ page }) => {
  await openTimer(page);
  await begin(page, "5 Minuten");
  await page.clock.fastForward("05:00");
  await page.getByRole("link", { name: "Zum Tagebuch" }).click();
  await expect(page.getByLabel("Atemübung in Minuten")).toBeHidden();
  await entries(page).getByRole("link", { name: /ändern/ }).click();
  await expect(page.getByLabel("Meditation in Minuten")).toBeHidden();
  await page.getByLabel("Atemübung in Minuten").fill("4");
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(entries(page)).toContainText("Atemübung 4 Minuten");
});

test("mit der Tastatur bedienbar: der Fokus geht nicht verloren", async ({ page }) => {
  await openTimer(page);
  await page.getByRole("radio", { name: "5 Minuten" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "10 Minuten" })).toBeChecked();
  await button(page, "Starten").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("group", { name: "Atemübung" })).toBeFocused();
  await page.clock.fastForward("01:30");
  await button(page, "Beenden").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("group", { name: "Atemübung" })).toBeFocused();
});

test("„Beenden“ und die Meldung liegen nicht hinter der Leiste unten", async ({ page }) => {
  await openTimer(page);
  const bar = (await page.getByRole("navigation", { name: "Bereiche" }).boundingBox())!;
  const aboveBar = async (target: Locator) => {
    await expect(target).toBeVisible();
    const box = (await target.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    // Am Computer steht die Leiste an der Seite oder oben.
    if (bar.y > 300) expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    else await expect(target).toBeInViewport({ ratio: 1 });
  };
  await begin(page, "1 Minute");
  await aboveBar(button(page, "Beenden"));
  await page.clock.fastForward("01:00");
  await aboveBar(page.getByText("steht im Tagebuch."));
});

test("ohne Bewegung bleibt der Kreis gleich groß", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTimer(page);
  await begin(page, "5 Minuten");
  const size = () => page.locator("[data-phase] > span").evaluate((circle) => circle.getBoundingClientRect().width);
  const before = await size();
  await page.clock.runFor(4_500);
  await expect(page.getByText("Ausatmen")).toBeVisible();
  expect(await size()).toBe(before);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar und auch mit großer Schrift ganz zu sehen: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openTimer(page);
    await expectReadable(page, 9);
    await page.goto(PATH);
    await begin(page, "5 Minuten");
    await expectReadable(page, 4);
  });
}
