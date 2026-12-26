import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { shiftDay } from "../../heute/rechnen";
import { toInstant } from "../../tagebuch/zeit";
import { expectReadable, problem, setBroken, signIn } from "../support/konto";

// Alle Gewohnheiten und Haken sind erfunden.
test.use({ timezoneId: "Europe/Berlin" });
const PATH = "/eintragen/gewohnheiten";
const API = "http://localhost:3211";
const today = () => localDay(new Date(), "Europe/Berlin");
/** So viele Tage in Folge, der letzte ist vor `ago` Tagen. */
const run = (count: number, ago = 0) => Array.from({ length: count }, (_, index) => shiftDay(today(), -ago - index));

type Seed = { name: string; goal: number; days?: string[]; ended?: boolean };

/** Spricht wie ein zweites Gerät direkt mit der Datenbank, mit der Anmeldung dieser Person. */
async function device(request: APIRequestContext, email: string) {
  const headers = { apikey: "sb_publishable_test" };
  const session = await (await request.post(`${API}/auth/v1/token?grant_type=password`, { headers, data: { email, password: "richtiges-passwort" } })).json();
  const signed = { ...headers, authorization: `Bearer ${session.access_token}` };
  const post = async (path: string, data: object) => {
    const answer = await request.post(`${API}/rest/v1/${path}`, { headers: signed, data });
    expect(answer.ok(), await answer.text()).toBe(true);
    return answer;
  };
  return {
    habits: async () => (await post("rpc/my_habits", {})).json() as Promise<{ id: string; name: string; days: string[] }[]>,
    remove: (id: string) => request.delete(`${API}/rest/v1/habits?id=eq.${id}&select=id`, { headers: signed }),
    async add({ name, goal, days = [], ended }: Seed) {
      const id = crypto.randomUUID();
      await post("habits", { id, name, symbol: "leaf", weekly_goal: goal });
      for (const day of days) await post("habit_checks", { habit_id: id, day });
      if (ended) await request.patch(`${API}/rest/v1/habits?id=eq.${id}&select=id`, { headers: signed, data: { archived_at: new Date().toISOString() } });
    },
  };
}

/** Meldet an, legt die Gewohnheiten an und öffnet die Seite. */
async function open(page: Page, request: APIRequestContext, ...seeds: Seed[]) {
  const email = await signIn(page);
  const other = await device(request, email);
  for (const seed of seeds) await other.add(seed);
  await page.goto(PATH);
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  return { email, other };
}

const center = (page: Page, name = "Dehnen") => page.getByRole("button", { name: new RegExp(`^${name} heute, `) });
const days = (page: Page) => page.getByRole("group", { name: "Die letzten sieben Tage" }).getByRole("button");
const tabs = (page: Page) => page.getByRole("group", { name: "Gewohnheit wählen" }).getByRole("button");
const shown = (page: Page, name: string) => expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
const pressed = (page: Page, value: boolean) => expect(center(page)).toHaveAttribute("aria-pressed", String(value));
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Zählt die Antworten auf Eingaben, damit ein Test auf das Speichern warten kann. */
function answers(page: Page) {
  let count = 0;
  page.on("requestfinished", (request) => { if (request.method() === "POST") count++; });
  return () => count;
}

test("ein neues Konto beginnt mit einem Tipp auf einen Vorschlag", async ({ page, request }) => {
  await open(page, request);
  await shown(page, "Womit fängst du an?");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(4);
  await page.getByRole("button", { name: "Dehnen 3-mal pro Woche" }).click();
  await shown(page, "Dehnen");
  await expect(center(page)).toContainText("Abhaken");

  const saved = answers(page);
  await center(page).click();
  await pressed(page, true);
  await expect(page.getByText("1 von 3 diese Woche. Heute ist erledigt.")).toBeVisible();
  await expect(days(page).last()).toHaveAttribute("aria-pressed", "true");
  await expect.poll(saved).toBe(1);
  await page.reload();
  await pressed(page, true);
  await expect(center(page)).toContainText("von 3");
});

test("eigene Gewohnheit anlegen, ohne Namen geht es nicht", async ({ page, request }) => {
  const { other } = await open(page, request);
  await page.getByRole("button", { name: "Eigene Gewohnheit" }).click();
  const sheet = page.getByRole("dialog", { name: "Neue Gewohnheit" });
  await sheet.getByRole("button", { name: "Anlegen" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Gib der Gewohnheit einen Namen.");
  await sheet.getByLabel("Name").fill("  Wasser  trinken ");
  await sheet.getByRole("radio", { name: "Jeden Tag" }).check();
  await sheet.getByRole("radio", { name: "Wasser" }).check();
  await sheet.getByLabel("Name").press("Enter");
  await expect(sheet).toBeHidden();
  await shown(page, "Wasser trinken");
  await expect(page.getByRole("heading", { level: 3 })).toHaveText("Meilenstein: 7 Tage");
  expect(await other.habits()).toMatchObject([{ name: "Wasser trinken", symbol: "drop", weekly_goal: 7, days: [] }]);

  // Das nächste Blatt beginnt leer und legt etwas Neues an.
  await page.getByRole("button", { name: "Neue Gewohnheit" }).click();
  await expect(sheet.getByLabel("Name")).toHaveValue("");
  await sheet.getByLabel("Name").fill("Lesen");
  await sheet.getByRole("button", { name: "Anlegen" }).click();
  await shown(page, "Lesen");
  await expect(tabs(page)).toHaveCount(2);
});

test("gestern nachtragen verlängert die Serie", async ({ page, request }) => {
  await open(page, request, { name: "Dehnen", goal: 7, days: [...run(1), ...run(3, 2)] });
  await expect(center(page)).toContainText("1Tag in Folge");
  await days(page).nth(5).click();
  await expect(center(page)).toContainText("5Tage in Folge");
  await expect(page.getByText("noch 2 Tage")).toBeVisible();
  await days(page).nth(5).click();
  await expect(center(page)).toContainText("1Tag in Folge");
  await expect(page.getByText("Serie: 1 Tag, deine längste: 3 Tage")).toBeVisible();
});

test("eine gerissene Serie heißt „Neue Serie“, ohne Tadel und ohne Null", async ({ page, request }) => {
  await open(page, request, { name: "Dehnen", goal: 7, days: run(8, 10) });
  await expect(center(page)).toHaveText("Neue Serie");
  await expect(page.getByRole("listitem").filter({ hasText: "7 Tage, erreicht" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "30 Tage, noch offen" })).toBeVisible();
});

for (const [taps, done] of [[2, false], [3, true], [4, false]] as const) {
  test(`${taps}-mal schnell tippen: Der letzte Stand gilt`, async ({ page, request }) => {
    const { other } = await open(page, request, { name: "Dehnen", goal: 3 });
    const saved = answers(page);
    await center(page).click({ clickCount: taps });
    await pressed(page, done);
    await expect.poll(saved).toBe(taps);
    await pressed(page, done);
    await expect(problem(page)).toHaveCount(0);
    expect((await other.habits())[0]!.days).toEqual(done ? [today()] : []);
  });
}

test("ohne Internet springt der Haken zurück, und ein Hinweis sagt es", async ({ page, context, request }) => {
  await open(page, request, { name: "Dehnen", goal: 3 });
  await context.setOffline(true);
  await center(page).click();
  await expect(problem(page)).toContainText("Keine Verbindung. Versuch es gleich noch einmal");
  await pressed(page, false);
  await context.setOffline(false);
  await center(page).click();
  await pressed(page, true);
  await expect(problem(page)).toHaveCount(0);
});

test("ging nur die Antwort verloren, macht ein zweiter Versuch nichts doppelt", async ({ page, request }) => {
  const { other } = await open(page, request);
  const lose = () => page.route(`**${PATH}`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await lose();
  await page.getByRole("button", { name: /^Dehnen/ }).click();
  await expect(problem(page)).toBeVisible();
  await page.unroute(`**${PATH}`);
  await page.getByRole("button", { name: /^Dehnen/ }).click();
  await shown(page, "Dehnen");
  await lose();
  await center(page).click();
  await expect(problem(page)).toBeVisible();
  await page.unroute(`**${PATH}`);
  await center(page).click();
  await pressed(page, true);
  await expect(problem(page)).toHaveCount(0);
  await expect.poll(other.habits).toMatchObject([{ name: "Dehnen", days: [today()] }]);
});

test("nach einer verlorenen Antwort überschreibt die nächste Gewohnheit nicht die vorige", async ({ page, context, request }) => {
  const { other } = await open(page, request, { name: "Lesen", goal: 5 });
  await page.route(`**${PATH}`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  const sheet = page.getByRole("dialog", { name: "Neue Gewohnheit" });
  const create = async (name: string) => {
    await page.getByRole("button", { name: "Neue Gewohnheit" }).click();
    await sheet.getByLabel("Name").fill(name);
    await sheet.getByRole("button", { name: "Anlegen" }).click();
  };
  await create("Dehnen");
  await expect(sheet.getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.unroute(`**${PATH}`);
  // Zurück im Netz lädt die Seite nach und zeigt, was doch angekommen ist.
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(tabs(page)).toHaveCount(2);
  await create("Yoga");
  await expect(tabs(page)).toHaveCount(3);
  expect((await other.habits()).map(({ name }) => name)).toEqual(["Lesen", "Dehnen", "Yoga"]);
});

test("bleibt die Seite über Mitternacht offen, rückt die Reihe weiter", async ({ page, request }) => {
  await open(page, request, { name: "Dehnen", goal: 7, days: run(2) });
  await page.clock.install({ time: toInstant(`${today()}T23:59`, "Europe/Berlin")! });
  await page.goto(PATH);
  const names = () => days(page).evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")!));
  await expect(days(page).last()).toHaveAttribute("aria-label", /^Dehnen, heute, /);
  const before = await names();
  await page.clock.fastForward("02:00");
  await expect.poll(names).not.toEqual(before);
  const after = await names();
  expect(after[4]).toBe(before[5]);
  // Was eben noch „heute“ hieß, ist jetzt gestern und bleibt abgehakt. Der neue Tag ist offen, die Serie steht.
  await expect(days(page).nth(5)).toHaveAttribute("aria-pressed", "true");
  await expect(days(page).last()).toHaveAttribute("aria-pressed", "false");
  await expect(center(page)).toContainText("2Tage in Folge");
});

// Zu jeder Uhrzeit hat mindestens einer dieser Orte ein anderes Datum als der Server.
for (const timezoneId of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
  test(`der Haken landet am Tag des Geräts: ${timezoneId}`, async ({ browser, baseURL, request }) => {
    const context = await browser.newContext({ baseURL, timezoneId, serviceWorkers: "block" });
    const page = await context.newPage();
    const { other } = await open(page, request, { name: "Dehnen", goal: 3 });
    await center(page).click();
    await expect.poll(other.habits).toMatchObject([{ days: [localDay(new Date(), timezoneId)] }]);
    await pressed(page, true);
    await expect(problem(page)).toHaveCount(0);
    await context.close();
  });
}

test("bearbeiten, beenden, zurückholen und löschen", async ({ page, request }) => {
  const { other } = await open(page, request, { name: "Dehnen", goal: 7, days: run(3) });
  await page.getByRole("button", { name: "Dehnen bearbeiten" }).click();
  const sheet = page.getByRole("dialog", { name: "Gewohnheit bearbeiten" });
  await expect(sheet.getByLabel("Name")).toHaveValue("Dehnen");
  await sheet.getByLabel("Name").fill("Yoga");
  await sheet.getByRole("radio", { name: "1-mal pro Woche" }).check();
  await expect(sheet).toContainText("Das gilt auch für vergangene Wochen");
  await sheet.getByRole("button", { name: "Speichern" }).click();
  await expect(sheet).toBeHidden();
  await shown(page, "Yoga");
  await expect(center(page, "Yoga")).toContainText(/Wochen?\sin\sFolge/);

  await page.getByRole("button", { name: "Yoga bearbeiten" }).click();
  await sheet.getByRole("button", { name: "Beenden" }).click();
  await expect(page.getByText("„Yoga“ ist beendet.")).toBeFocused();
  await shown(page, "Womit fängst du an?");
  await expect(page.getByRole("region", { name: "Beendet" })).toContainText("3 Haken");

  await page.getByRole("button", { name: "Yoga zurückholen" }).click();
  await shown(page, "Yoga");
  await expect(page.getByRole("region", { name: "Beendet" })).toHaveCount(0);

  await page.getByRole("button", { name: "Yoga bearbeiten" }).click();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("„Yoga“ endgültig löschen? 3 Haken gehen mit verloren.");
    void dialog.dismiss();
  });
  await sheet.getByRole("button", { name: "Löschen" }).click();
  await expect(sheet).toBeVisible();
  expect(await other.habits()).toHaveLength(1);
  page.once("dialog", (dialog) => dialog.accept());
  await sheet.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText("„Yoga“ ist gelöscht.")).toBeVisible();
  expect(await other.habits()).toEqual([]);
});

test("die dreizehnte Gewohnheit wird erklärt und nicht angelegt, eine beendete zählt nicht mit", async ({ page, request }) => {
  const { other } = await open(page, request, ...Array.from({ length: 12 }, (_, index) => ({ name: `Nummer ${index + 1}`, goal: 3 })), { name: "Alt", goal: 3, ended: true });
  await page.getByRole("button", { name: "Neue Gewohnheit" }).click();
  const sheet = page.getByRole("dialog", { name: "Neue Gewohnheit" });
  await sheet.getByLabel("Name").fill("Zu viel");
  await sheet.getByRole("button", { name: "Anlegen" }).click();
  await expect(sheet.getByRole("alert")).toContainText("Mehr als 12 laufende Gewohnheiten gehen nicht.");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Alt zurückholen" }).click();
  await expect(problem(page)).toContainText("Mehr als 12 laufende Gewohnheiten gehen nicht.");
  expect(await other.habits()).toHaveLength(13);
});

test("auf einem anderen Gerät gelöscht: Der Haken wird erklärt, die Seite bleibt stehen", async ({ page, request }) => {
  const { other } = await open(page, request, { name: "Dehnen", goal: 3 }, { name: "Lesen", goal: 5 });
  await other.remove((await other.habits())[0]!.id);
  await center(page).click();
  await expect(problem(page)).toContainText("Diese Gewohnheit gibt es nicht mehr.");
  await shown(page, "Lesen");
});

test("zwischen Gewohnheiten wechseln, jede behält ihre Farbe", async ({ page, request }) => {
  await open(page, request, { name: "Dehnen", goal: 3 }, { name: "Alt", goal: 3, ended: true }, { name: "Lesen", goal: 7, days: run(2) });
  const color = (index: number) => tabs(page).nth(index).evaluate((tab) => getComputedStyle(tab.querySelector("svg")!.parentElement!).color);
  await expect(tabs(page)).toHaveCount(2);
  await expect(tabs(page).first()).toHaveAttribute("aria-pressed", "true");
  expect(await color(0)).not.toBe(await color(1));
  await tabs(page).last().click();
  await shown(page, "Lesen");
  await expect(center(page, "Lesen")).toContainText("2Tage in Folge");
  await center(page, "Lesen").click();
  await expect(center(page, "Lesen")).toHaveAttribute("aria-pressed", "false");
  await shown(page, "Lesen");
});

test("mit dem Konto des anderen ist nichts davon zu sehen", async ({ page, browser, baseURL, request }) => {
  await open(page, request, { name: "Dehnen", goal: 3, days: run(1) });
  const other = await (await browser.newContext({ baseURL })).newPage();
  await open(other, request);
  await shown(other, "Womit fängst du an?");
  await other.goto("/");
  await expect(other.getByRole("region", { name: "Erholung" })).toBeVisible();
  await expect(other.getByRole("region", { name: "Heute abhaken" })).toHaveCount(0);
  await other.context().close();
});

test("ohne Anmeldung führt die Seite zur Anmeldung", async ({ page }) => {
  await page.goto(PATH);
  await expect(page).toHaveURL(/\/anmelden$/);
});

test("alles geht mit der Tastatur", async ({ page, request }) => {
  await open(page, request, { name: "Dehnen", goal: 3 });
  await center(page).focus();
  await page.keyboard.press("Space");
  await pressed(page, true);
  await expect(center(page)).toBeFocused();
  const edit = page.getByRole("button", { name: "Dehnen bearbeiten" });
  await edit.focus();
  await page.keyboard.press("Enter");
  const three = page.getByRole("dialog").getByRole("radio", { name: "3-mal pro Woche" });
  await three.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog").getByRole("radio", { name: "4-mal pro Woche" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(edit).toBeFocused();
});

test("Knöpfe sind groß genug zum Tippen, auch auf dem kleinsten Bildschirm", async ({ page, request, isMobile }) => {
  test.skip(!isMobile, "gilt für Finger");
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, request, { name: "Dehnen", goal: 3 }, { name: "Lesen", goal: 3 }, { name: "Alt", goal: 3, ended: true });
  for (const button of await page.getByRole("main").getByRole("button").filter({ visible: true }).all()) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height), (await button.getAttribute("aria-label")) ?? (await button.innerText())).toBeGreaterThanOrEqual(44);
  }
});

test("die Ringe sind gezeichnet und stehen mit „Bewegung reduzieren“ still", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, request, { name: "Dehnen", goal: 7, days: run(20) });
  const rings = page.getByRole("img", { name: "Dehnen, die letzten zwölf Wochen: 2 mit erreichtem Ziel" }).or(page.getByRole("img", { name: "Dehnen, die letzten zwölf Wochen: 3 mit erreichtem Ziel" }));
  const picture = () => rings.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const painted = () => rings.evaluate((canvas: HTMLCanvasElement) => canvas.width > 0 && canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value > 200));
  await expect.poll(painted).toBe(true);
  const first = await picture();
  await page.waitForTimeout(400);
  expect(await picture() === first).toBe(true);
  // Ein Haken weniger zeichnet neu, ganz ohne Bewegung.
  await center(page).click();
  await expect.poll(async () => await picture() === first).toBe(false);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar auf kleinen Bildschirmen und mit größter Schrift: ${colorScheme}`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page, request, { name: "Kein Handy im Bett", goal: 7, days: run(8) }, { name: "Lesen", goal: 3 }, { name: "Alt", goal: 3, ended: true });
    await expectReadable(page, 25);
    await page.getByRole("button", { name: "Kein Handy im Bett bearbeiten" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.addStyleTag({ content: "html { font-size: 51px !important; }" });
    const cut = () => page.getByRole("main").evaluate((main) => [...main.querySelectorAll("p, h1, h2, h3, strong, legend, button")].filter((text) => text.scrollWidth > text.clientWidth + 1 && text.clientWidth > 1 && getComputedStyle(text).display !== "inline").map((text) => text.textContent));
    for (const width of [320, 393, 1280]) {
      await page.setViewportSize({ width, height: 700 });
      expect(await overflow(page), String(width)).toBeLessThanOrEqual(0);
      expect(await cut(), String(width)).toEqual([]);
    }
    await page.keyboard.press("Escape");
    expect(await cut()).toEqual([]);
  });
}

test("„Heute“ und die Seite zeigen denselben Haken", async ({ page, request }) => {
  await open(page, request, { name: "Dehnen", goal: 3 }, { name: "Lesen", goal: 7, days: run(2, 1) }, { name: "Alt", goal: 3, ended: true });
  await page.goto("/");
  const section = page.getByRole("region", { name: "Heute abhaken" });
  await expect(section.getByRole("button")).toHaveCount(2);
  await expect(section.getByRole("status")).toHaveText("0 von 2");
  await section.getByRole("button", { name: /^Lesen, 2 Tage in Folge/ }).click();
  await expect(section.getByRole("button", { name: /^Lesen, 3 Tage in Folge/ })).toHaveAttribute("aria-pressed", "true");
  await expect(section.getByRole("status")).toHaveText("1 von 2");
  await section.getByRole("button", { name: /^Dehnen/ }).click();
  await expect(section.getByRole("status")).toHaveText("Alles erledigt");
  await section.getByRole("link", { name: "Ringe und Meilensteine" }).click();
  await shown(page, "Dehnen");
  await pressed(page, true);
  const saved = answers(page);
  await center(page).click();
  await pressed(page, false);
  await expect.poll(saved).toBe(1);
  await page.goto("/");
  await expect(section.getByRole("status")).toHaveText("1 von 2");
});

test("bei einer Störung bleibt „Heute“ benutzbar", async ({ page, request }) => {
  const { email } = await open(page, request, { name: "Dehnen", goal: 3 });
  await setBroken(request, email, "daten");
  await page.goto("/");
  await expect(page.getByText("Deine Gewohnheiten lassen sich gerade nicht laden.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Erholung" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Übertragung" })).toBeVisible();
});
