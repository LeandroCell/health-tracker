import { randomUUID } from "node:crypto";
import { type Page, expect, test } from "@playwright/test";
import { signIn } from "../support/konto";

const URL = "/trends/gewicht";
/** Ein echtes, sehr kleines JPEG aus dem Browser, damit kein Foto im Repo liegt. */
const makePhoto = async (page: Page, color: string) => Buffer.from(await page.evaluate((fill) => {
  const canvas = document.createElement("canvas");
  canvas.width = 30; canvas.height = 40;
  const context = canvas.getContext("2d")!;
  context.fillStyle = fill; context.fillRect(0, 0, 30, 40);
  return canvas.toDataURL("image/jpeg").split(",")[1]!;
}, color), "base64");
const file = (buffer: Buffer) => ({ name: "foto.jpg", mimeType: "image/jpeg", buffer });
const dialog = (page: Page) => page.getByRole("dialog", { name: /Messung/ });
const data = async (page: Page) => (await page.request.get(`${URL}/daten`)).json();
const day = (back: number) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);

/** Fotos und Umfänge sind eingeklappt, damit das tägliche Gewicht schnell geht. */
async function waist(page: Page, value: string) {
  await dialog(page).getByText("Fotos und Umfänge").click();
  await dialog(page).getByLabel("Bauch").fill(value);
}

async function setUp(page: Page) {
  await page.goto(URL);
  await page.getByLabel("Größe in cm").fill("180");
  await page.getByLabel("Alter").fill("30");
  await page.getByRole("button", { name: "Profil speichern" }).click();
  await expect(page.getByRole("heading", { name: "Noch keine Messung" })).toBeVisible();
}

async function measure(page: Page, weight: string, back: number, more?: () => Promise<void>) {
  await page.getByRole("button", { name: /^(Neue Messung|Erste Messung eintragen)$/ }).click();
  await dialog(page).getByLabel("Datum").fill(day(back));
  await dialog(page).getByLabel("Gewicht in kg").fill(weight);
  await more?.();
  await dialog(page).getByRole("button", { name: "Speichern" }).click();
  await expect(dialog(page)).toBeHidden();
}

test("vom ersten Öffnen bis zur zweiten Messung, und alles ist nach dem Neuladen noch da", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page);
  await setUp(page);
  await measure(page, "90", 14);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Start bei 90 kg");
  // Ohne Umfänge wird nichts erfunden.
  await expect(page.getByText("Noch keine Umfänge eingetragen.")).toBeVisible();
  await expect(page.locator("#facts")).toContainText("Noch nicht eingetragen");
  await measure(page, "88", 0, () => waist(page, "95"));
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("2 kg leichter in 14 Tagen");
  await expect(page.locator("#table tbody tr, #table tr")).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.locator("body").innerText()).not.toMatch(/NaN|undefined|Infinity/);
  expect(errors).toEqual([]);
});

test("ein eigenes Ziel darf eine Nachkommastelle haben", async ({ page }) => {
  await signIn(page);
  await setUp(page);
  await measure(page, "90", 0);
  await page.getByLabel("Ziel ist Normalgewicht").uncheck();
  await page.getByLabel("Zielgewicht in kg").fill("77.7");
  await page.getByRole("button", { name: "Profil speichern" }).click();
  await expect(page.locator("#gS")).toContainText("bis 77,7 kg.");
  await page.reload();
  await expect(page.getByLabel("Zielgewicht in kg")).toHaveValue("77.7");
});

test("neue Messung: Vergleich, Plus und Minus, und kein Feld ragt über ein anderes", async ({ page }) => {
  await signIn(page);
  await setUp(page);
  await measure(page, "90", 14);
  await page.getByRole("button", { name: "Neue Messung" }).click();
  const weight = dialog(page).getByLabel("Gewicht in kg");
  await expect(weight).toHaveValue("");
  await expect(dialog(page).locator("#fH")).toHaveText(/^Zuletzt 90 kg am /);
  await dialog(page).getByRole("button", { name: "0,1 weniger" }).click();
  await expect(weight).toHaveValue("89.9");
  await expect(dialog(page).locator("#fH")).toHaveText(/^−0,1 kg seit dem /);
  await dialog(page).getByRole("button", { name: "0,1 mehr" }).click();
  await expect(weight).toHaveValue("90.0");
  await dialog(page).getByText("Fotos und Umfänge").click();
  for (const width of [320, 393, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    const outside = await dialog(page).evaluate((sheet) => {
      const edge = sheet.getBoundingClientRect();
      const boxes = [...sheet.querySelectorAll("input:not([type=file]), button, h2")].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
      return boxes.filter((a, i) => a.left < edge.left || a.right > edge.right || boxes.slice(i + 1).some((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length;
    });
    expect(outside, `${width} px`).toBe(0);
  }
  await dialog(page).getByRole("button", { name: "Abbrechen" }).click();
  await expect(dialog(page)).toBeHidden();
});

test("die Skala nennt Start, heute und Ziel", async ({ page }) => {
  await signIn(page);
  await setUp(page);
  await measure(page, "100", 14);
  const scale = page.locator("#tape");
  // Am ersten Tag liegen Start und heute aufeinander, dann zählt nur heute.
  await expect(scale).toContainText("Jetzt100");
  await expect(scale).not.toContainText("Start");
  await measure(page, "90", 0);
  for (const text of ["Start100", "Jetzt90", "Ziel80,5"]) await expect(scale).toContainText(text);
  await expect(scale).toHaveAttribute("aria-label", "Vom Start mit 100 kg bis zum Ziel mit 80,5 kg. Jetzt 90 kg.");
});

test("Fotos: hochladen, ansehen, ersetzen und mit der Messung löschen", async ({ page }) => {
  await signIn(page);
  await setUp(page);
  await measure(page, "90", 0, async () => dialog(page).getByLabel("Foto Seite").setInputFiles(file(await makePhoto(page, "#336699"))));
  await expect.poll(() => page.locator("#imgA").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(30);
  const first = (await data(page)).entries[0].photos.side;
  const answer = await page.request.get(`${URL}/fotos/${first}`);
  expect(answer.headers()).toMatchObject({ "content-type": "image/jpeg", "cache-control": "private, no-store" });

  await page.getByRole("button", { name: /bearbeiten$/ }).click();
  // Das Blatt zeigt das gespeicherte Foto und nach der Wahl sofort das neue.
  const preview = dialog(page).locator("#fI-side");
  await expect(preview).toBeVisible();
  const before = await preview.getAttribute("src");
  const second = await makePhoto(page, "#996633");
  await dialog(page).getByLabel("Foto Seite").setInputFiles(file(second));
  await expect(preview).not.toHaveAttribute("src", before!);
  await expect.poll(() => preview.evaluate((image: HTMLImageElement) => !image.hidden && image.naturalWidth)).toBe(30);
  await dialog(page).getByRole("button", { name: "Speichern" }).click();
  await expect(dialog(page)).toBeHidden();
  const replaced = (await data(page)).entries[0].photos.side;
  expect(replaced).not.toBe(first);
  expect((await page.request.get(`${URL}/fotos/${first}`)).status()).toBe(404);

  await page.getByRole("button", { name: /bearbeiten$/ }).click();
  await page.getByRole("button", { name: "Messung löschen" }).click();
  await page.getByRole("button", { name: "Wirklich löschen?" }).click();
  await expect(page.getByRole("heading", { name: "Noch keine Messung" })).toBeVisible();
  expect((await page.request.get(`${URL}/fotos/${replaced}`)).status()).toBe(404);
});

test("das Konto des anderen sieht weder Werte noch Fotos, und keiner schreibt beim anderen", async ({ page, browser, baseURL }) => {
  await signIn(page);
  await setUp(page);
  await measure(page, "90", 0, async () => dialog(page).getByLabel("Foto Vorn").setInputFiles(file(await makePhoto(page, "#336699"))));
  const mine = await data(page);
  const photo = `${URL}/fotos/${mine.entries[0].photos.front}`;

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  expect(await data(other)).toMatchObject({ profile: null, entries: [] });
  expect((await other.request.get(photo)).status()).toBe(404);
  await other.goto(URL);
  await expect(other.getByLabel("Größe in cm")).toHaveValue("");
  // Eine Seite, die noch für das erste Konto geladen ist, darf nicht in das zweite schreiben.
  const entry = { date: day(0), weight: 70 };
  for (const headers of [{ "x-person": mine.person }, {}] as Record<string, string>[]) {
    expect((await other.request.put(`${URL}/daten`, { data: { entry, was: null }, headers })).status()).toBe(409);
    expect((await other.request.delete(`${URL}/daten?tag=${day(0)}`, { headers })).status()).toBe(409);
  }
  await setUp(other);
  await measure(other, "70", 0);
  expect((await data(page)).entries).toEqual(mine.entries);
  await other.context().close();
});

test("doppelt gesendet ändert nichts, ein anderer Wert am selben Tag wird abgelehnt", async ({ page }) => {
  await signIn(page);
  const { person } = await data(page);
  const put = async (entry: object, was: string | null = null) => (await page.request.put(`${URL}/daten`, { data: { entry, was }, headers: { "x-person": person } })).status();
  const entry = { date: day(3), weight: 80.4, m: { waist: 90.5 } };
  expect([await put(entry), await put(entry)]).toEqual([200, 200]);
  expect(await put({ ...entry, weight: 81 })).toBe(409);
  // Auf einen anderen Tag verschieben, ebenfalls doppelt.
  const moved = { ...entry, date: day(2) };
  expect([await put(moved, day(3)), await put(moved, day(3))]).toEqual([200, 200]);
  expect(await put({ ...entry, date: day(1) }, day(3))).toBe(409);
  expect((await data(page)).entries).toEqual([{ ...moved, note: "" }]);
});

test("ohne Anmeldung kommt man nicht hinein, und nur Fotos lassen sich hochladen", async ({ page, request }) => {
  for (const path of ["", "/daten", `/fotos/${randomUUID()}`]) {
    const answer = await request.get(URL + path, { maxRedirects: 0 });
    expect([answer.status(), answer.headers().location]).toEqual([307, "/anmelden"]);
  }
  await signIn(page);
  const { person } = await data(page);
  const send = (body: Buffer) => page.request.put(`${URL}/fotos/${randomUUID()}`, { data: body, headers: { "x-person": person, "content-type": "image/jpeg" } });
  expect((await send(Buffer.from("<script>"))).status()).toBe(400);
  expect((await send(Buffer.alloc(2_000_001, 0xff))).status()).toBe(413);
});

test("ohne Internet bleiben die Eingaben stehen, und der zweite Versuch klappt", async ({ page, context }) => {
  await signIn(page);
  await setUp(page);
  await page.getByRole("button", { name: "Erste Messung eintragen" }).click();
  await dialog(page).getByLabel("Gewicht in kg").fill("90");
  await context.setOffline(true);
  await dialog(page).getByRole("button", { name: "Speichern" }).click();
  await expect(dialog(page).getByRole("status")).toHaveText(/^Keine Verbindung/);
  await expect(dialog(page).getByLabel("Gewicht in kg")).toHaveValue("90");
  await context.setOffline(false);
  await dialog(page).getByRole("button", { name: "Speichern" }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Start bei 90 kg");
});

test("Messungen aus dem alten Tracker lassen sich mit Fotos übernehmen", async ({ page }) => {
  await signIn(page);
  await page.goto(URL);
  const id = randomUUID();
  const old = {
    format: "gewichts-tracker-1", profile: { height: 180, age: 30, goal: 80.5, auto: true }, photos: { [id]: (await makePhoto(page, "#336699")).toString("base64") },
    entries: [{ date: day(30), weight: 95, m: { waist: 100, neck: 40 }, photos: { front: id }, marks: { waist: [0.2, 0.8, 0.6] } }, { date: day(1), weight: 90, m: { waist: 96, neck: 39 } }],
  };
  const load = (content: string) => page.getByLabel("Datei mit alten Messungen laden").setInputFiles({ name: "alt.json", mimeType: "application/json", buffer: Buffer.from(content) });
  await load("{}");
  await expect(page.getByText("Das ist keine Datei aus dem alten Gewichts-Tracker.")).toBeVisible();
  await load(JSON.stringify(old));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("5 kg leichter in 29 Tagen");
  await page.getByLabel("Termin").selectOption(day(30));
  await expect(page.locator("#mark")).toContainText("Bauch 100 cm");
});

test("tägliche Gewichte: ruhige Linie, Zeiträume und ein kurzes Protokoll", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page);
  await setUp(page);
  const { person } = await data(page);
  const headers = { "x-person": person };
  // Vor 100 Tagen eine Messung mit Umfang, danach täglich nur das Gewicht: vor 80 Tagen 100 kg, gestern 92,1 kg.
  const entries = [{ date: day(100), weight: 105, m: { waist: 110 } }, ...Array.from({ length: 80 }, (_, i) => ({ date: day(i + 1), weight: 92 + (i + 1) / 10 }))];
  const states = await Promise.all(entries.map(async (entry) => (await page.request.put(`${URL}/daten`, { data: { entry, was: null }, headers })).status()));
  expect(new Set(states)).toEqual(new Set([200]));
  await page.goto(URL);
  // Das Gewicht von heute: antippen, Zahl eingeben, Return.
  await page.getByRole("button", { name: "Neue Messung" }).click();
  await expect(dialog(page).getByLabel("Gewicht in kg")).toBeFocused();
  await expect(dialog(page).getByLabel("Bauch")).toBeHidden();
  await page.keyboard.type("92");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("13 kg leichter in 100 Tagen");
  await expect(page.locator("#lP")).toHaveText(`seit dem ${day(28).split("-").reverse().join(".")}`);

  // Jeder Wert ist ein zarter Punkt, groß nur Messungen mit Umfang oder Foto und der neueste Wert.
  const dots = page.locator("#dots");
  const count = async () => (await dots.getAttribute("d"))!.match(/M/g)!.length;
  expect(await count()).toBe(82);
  await expect(page.locator("#cW > circle")).toHaveCount(2);
  expect(await page.locator("#cT > div").count()).toBeLessThan(8);
  const span = (name: string) => page.getByRole("group", { name: "Zeitraum" }).getByRole("button", { name, exact: true });
  await expect(span("Alles")).toHaveAttribute("aria-pressed", "true");
  await span("3 Monate").click();
  await expect.poll(count).toBe(81);
  await expect(page.locator("#cW")).not.toContainText("Prognose");
  await span("Monat").click();
  await expect(span("Monat")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#cW")).toContainText("96");
  await span("Alles").click();
  await expect.poll(count).toBe(82);

  const rows = page.locator("#table tr");
  await expect(rows).toHaveCount(9);
  await page.getByRole("button", { name: "Alle 82 Messungen zeigen" }).click();
  await expect(rows).toHaveCount(83);
  expect(await page.locator("body").innerText()).not.toMatch(/NaN|undefined|Infinity/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("von Trends hin und wieder zurück", async ({ page }) => {
  await signIn(page);
  const early: string[] = [];
  page.on("request", (request) => { if (request.url().includes(URL)) early.push(request.url()); });
  await page.goto("/trends", { waitUntil: "networkidle" });
  expect(early).toEqual([]);
  await page.getByRole("main").getByRole("link", { name: "Gewicht" }).click();
  await expect(page).toHaveURL(URL);
  await expect(page.getByRole("heading", { level: 1, name: "Gewicht" })).toBeVisible();
  await page.getByRole("link", { name: "Trends" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trends" })).toBeVisible();
});

test("der Regler über den Fotos folgt dem Finger, wo man ihn auch anfasst", async ({ page }) => {
  await signIn(page);
  await setUp(page);
  await measure(page, "90", 14, async () => dialog(page).getByLabel("Foto Seite").setInputFiles(file(await makePhoto(page, "#336699"))));
  await measure(page, "88", 0, async () => dialog(page).getByLabel("Foto Seite").setInputFiles(file(await makePhoto(page, "#996633"))));
  const slider = page.getByRole("slider", { name: "Vorher und nachher überblenden" });
  await page.locator("#stage").scrollIntoViewIfNeeded();
  // Das iPhone bewegt einen eigenen Regler nur am unsichtbaren Griff. Finger werden deshalb als reine Zeigerereignisse nachgestellt.
  const drag = (steps: [string, number, number][]) => page.locator("#stage").evaluate((stage, list) => {
    const box = stage.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height * 0.56];
    const target = document.elementFromPoint(x, y)!;
    for (const [type, dx, dy] of list) target.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerType: "touch", pointerId: 7, clientX: x + dx * box.width, clientY: y + dy * box.height }));
  }, steps);
  await drag([["pointerdown", 0, 0], ["pointermove", 0.1, 0], ["pointermove", 0.25, 0], ["pointerup", 0.25, 0]]);
  await expect(slider).toHaveValue("75");
  expect(await page.locator("#stage").evaluate((stage) => stage.style.getPropertyValue("--p"))).toBe("75%");
  // Beim Scrollen über das Foto bleibt der Regler stehen.
  await drag([["pointerdown", 0, 0], ["pointermove", 0, 0.1], ["pointercancel", 0, 0.1], ["pointermove", 0.3, 0.1]]);
  await expect(slider).toHaveValue("75");
  // Antippen springt an die Stelle.
  await drag([["pointerdown", -0.3, 0], ["pointerup", -0.3, 0]]);
  await expect(slider).toHaveValue("20");

  const box = (await page.locator("#stage").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(slider).toHaveValue("60");
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("60.5");
});
