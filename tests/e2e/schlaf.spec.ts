import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, signIn } from "../support/konto";

const YESTERDAY = shiftDay(localDay(new Date(), "Europe/Berlin"), -1);
/** Erfundene Nächte an aufeinanderfolgenden Tagen. `null` heißt: Uhr nicht getragen. */
const nights = (values: (number | null)[], last = YESTERDAY) =>
  values.flatMap((value, index) => (value === null ? [] : [{ day: shiftDay(last, index - values.length + 1), metric: "sleep_minutes", value }]));
const same = (count: number) => Array<number>(count).fill(420);

/** Nächte mit Phasen, die letzte endet an `last`. Jede beginnt um 22 Uhr in UTC und dauert 7 Stunden und 20 Minuten, davon 20 Minuten wach. */
const phases = (count: number, last = YESTERDAY) =>
  Array.from({ length: count }, (_, ago) => {
    const start = Date.parse(`${shiftDay(last, -ago - 1)}T22:00:00Z`);
    const at = (minutes: number) => new Date(start + minutes * 60_000).toISOString();
    return ([["core", 0, 120], ["deep", 120, 210], ["awake", 210, 230], ["core", 230, 350], ["rem", 350, 440]] as const).map(([phase, from, to]) => ({ phase, start: at(from), end: at(to) }));
  }).flat();
/** Uhrzeit am Ort, wie die Seite sie schreibt. */
const clock = (day: string, time: string) =>
  new Date(`${day}T${time}Z`).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "numeric", minute: "2-digit" }).replace(/^0(\d)/, "$1");

async function sendNights(request: APIRequestContext, key: string, dailyMetrics: object[], sleepSegments: object[] = []) {
  const answer = await request.post("/api/ingest", { data: { ...packet, dailyMetrics, sleepSegments }, headers: { authorization: `Bearer ${key}` } });
  expect(answer.status()).toBe(200);
}
async function open(page: Page, request: APIRequestContext, dailyMetrics: object[], query = "", sleepSegments: object[] = []) {
  await signIn(page);
  const key = await createKey(page);
  await sendNights(request, key, dailyMetrics, sleepSegments);
  await page.goto(`/trends/schlaf${query}`);
  await expect(night(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Schlafdauer" })).toBeVisible();
  return key;
}
const night = (page: Page) => page.getByRole("region", { name: "Deine Nächte" });
const balance = (page: Page) => page.getByRole("region", { name: "Schlafkonto" });
const times = (page: Page) => page.getByRole("region", { name: "Schlafzeiten" });
const depth = (page: Page) => page.getByTestId("tiefe");
const regularity = (page: Page) => page.getByRole("region", { name: "Regelmäßigkeit" });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const month = [...same(30), 420, 360, 450, null, 300, 420, 340];

test("ohne Anmeldung geht es zur Anmeldung", async ({ request }) => {
  expect((await request.get("/trends/schlaf")).url()).toMatch(/\/anmelden$/);
});

test("über Trends hin und zurück, die Kachel nennt keine Stufe mehr", async ({ page }) => {
  await signIn(page);
  await page.goto("/trends");
  const link = page.getByRole("main").getByRole("link", { name: "Schlaf", exact: true });
  await expect(link).not.toContainText("Stufe");
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "Schlaf" })).toBeVisible();
  await page.getByRole("link", { name: "Zurück zu Trends" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trends" })).toBeVisible();
});

test("ein neues Konto sieht keine erfundenen Werte", async ({ page }) => {
  await signIn(page);
  await page.goto("/trends/schlaf");
  await expect(page.getByRole("heading", { name: "Noch keine Nacht" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/\d:\d\d/);
  await expect(balance(page)).toHaveCount(0);
});

test("die letzte Nacht im Vergleich, das Schlafkonto und der übliche Bereich", async ({ page, request }) => {
  await open(page, request, nights(month));
  await expect(night(page)).toContainText("Nacht auf gestern");
  await expect(night(page)).toContainText("5:40Std.");
  await expect(night(page)).toContainText("weniger als sonst");
  await expect(balance(page)).toContainText("3 Std. 50 Min. weniger");
  await expect(balance(page)).toContainText("6 Nächte");
  await expect(regularity(page)).toContainText("7:00 bis 7:00");
});

test("eine andere Nacht antippen zeigt ihre Dauer, auch mit den Pfeiltasten", async ({ page, request }) => {
  await open(page, request, nights(month));
  const all = night(page).getByRole("radio");
  await expect(all.last()).toBeChecked();
  const short = night(page).getByRole("radio", { name: /5 Std\. 0 Min\./ });
  await night(page).locator("label", { has: page.getByRole("radio", { name: /5 Std\. 0 Min\./ }) }).click();
  await expect(short).toBeChecked();
  await expect(night(page)).toContainText("5:00Std.");
  await short.focus();
  await page.keyboard.press("ArrowRight");
  await expect(night(page)).toContainText("7:00Std.");
  await expect(night(page).getByRole("radio", { name: /kein Wert/ }).first()).toBeDisabled();
});

test("mit wenigen Nächten steht da, was noch fehlt", async ({ page, request }) => {
  await open(page, request, nights([400, 480, 360]));
  await expect(night(page)).toContainText("2 Std. kürzer als deine längste");
  await expect(balance(page)).toContainText("14 Nächte");
  await expect(regularity(page)).toContainText("Noch 11 Nächte");
});

test("ohne Phasen bleibt die Seite wie bisher und sagt, was fehlt", async ({ page, request }) => {
  await open(page, request, nights(month));
  await expect(depth(page)).toHaveCount(0);
  await expect(times(page)).toContainText("fehlen noch Nächte mit Uhrzeiten");
});

test("die Phasen einer Nacht, zum Antippen und mit der Tastatur", async ({ page, request, isMobile }) => {
  await open(page, request, nights([...same(20)], shiftDay(YESTERDAY, -14)), "", phases(14));
  const evening = shiftDay(YESTERDAY, -1);
  const whole = `Von ${clock(evening, "22:00")} bis ${clock(YESTERDAY, "05:20")} Uhr`;
  await expect(night(page)).toContainText("7:00Std.");
  await expect(night(page)).toContainText(whole);
  await expect(night(page).locator("dl")).toHaveText(/Wach\s*0:20\s*REM\s*1:30\s*Kern\s*4:00\s*Tief\s*1:30/);

  const deep = `Tief von ${clock(YESTERDAY, "00:00")} bis ${clock(YESTERDAY, "01:30")}`;
  const { width } = (await depth(page).boundingBox())!;
  const position = { x: width * 0.36, y: 60 };
  if (isMobile) {
    await depth(page).tap({ position });
    await expect(night(page)).toContainText(deep);
    await depth(page).tap({ position });
  } else {
    await depth(page).hover({ position });
    await expect(night(page)).toContainText(deep);
  }
  // Auch das simulierte iPhone hat einen Mauszeiger. Er bliebe sonst über der Kurve stehen und wählte immer wieder dieselbe Stelle.
  await page.mouse.move(0, 0);
  await expect(night(page)).toContainText(whole);

  const slider = night(page).getByRole("slider", { name: "Verlauf der Nacht" });
  await expect(slider).toHaveAttribute("aria-valuetext", whole);
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuetext", deep);
  await page.keyboard.press("Escape");
  await expect(slider).toHaveAttribute("aria-valuetext", whole);
});

test("eine Nacht ohne Phasen lässt den Kalender stehen, wo er ist", async ({ page, request }) => {
  await open(page, request, nights([400, 410, 420], shiftDay(YESTERDAY, -2)), "", phases(2));
  // Vom Anfang der Karte aus gemessen, denn beim Antippen kann die Seite scrollen.
  const place = async () => (await night(page).getByRole("radiogroup").boundingBox())!.y - (await night(page).boundingBox())!.y;
  const before = await place();
  await night(page).locator("label", { has: page.getByRole("radio", { name: /6 Std\. 40 Min\./ }) }).click();
  await expect(night(page)).toContainText("6:40Std.");
  await expect(night(page)).toContainText("Zu dieser Nacht gibt es nur die Dauer");
  expect(await place()).toBeCloseTo(before, 0);
});

test("die Einschlafzeit, erst die letzte, ab 14 Nächten die übliche", async ({ page, request }) => {
  const key = await open(page, request, [], "", phases(13));
  const evening = shiftDay(YESTERDAY, -1);
  await expect(times(page)).toContainText(`${clock(evening, "22:00")} bis ${clock(YESTERDAY, "05:20")}Uhr`);
  await expect(times(page)).toContainText("Noch 1 Nacht,");
  await sendNights(request, key, [], phases(14));
  await page.reload();
  await expect(times(page)).toContainText("der letzten 14 Nächte");
  // Die Säulen füllen die Karte, neben den Uhrzeiten bleibt kein Loch.
  const chart = (await times(page).getByRole("img").boundingBox())!;
  const last = (await times(page).getByRole("img").locator("i").last().boundingBox())!;
  expect(last.x + last.width).toBeGreaterThan(chart.x + chart.width * 0.8);
  await expect(times(page).getByRole("img")).toHaveAttribute("aria-label", /^(\w\w \d+:\d\d bis \d+:\d\d(, )?){14}$/);
});

test("auch die Phasen sieht das andere Konto nicht, und doppelt gesendet ändert sich nichts", async ({ page, request, browser, baseURL }) => {
  const key = await open(page, request, [], "", phases(3));
  const before = await page.getByRole("main").innerText();
  await sendNights(request, key, [], phases(3));
  await page.reload();
  await expect(depth(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Schlafdauer" })).toBeVisible();
  expect(await page.getByRole("main").innerText()).toBe(before);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await open(other, request, nights([400]));
  await expect(depth(other)).toHaveCount(0);
  await other.context().close();
});

test("alte Nächte tragen ihr Datum", async ({ page, request }) => {
  await open(page, request, nights([420, 400], "2026-01-15"));
  await expect(night(page)).toContainText(/Nacht auf den 15\. Januar/);
});

test("der Verlauf zeigt auch ein ganzes Jahr und behält die gewählte Nacht", async ({ page, request }) => {
  await open(page, request, nights([400, 440], "2026-01-15"), "?ansicht=woche&tag=2026-01-14");
  const chart = page.getByRole("region", { name: "Schlafdauer" });
  await expect(chart).toContainText("7 Std. 0 Min.");
  await night(page).locator("label").filter({ has: page.getByRole("radio", { name: /6 Std\. 40 Min\./ }) }).click();
  await page.getByRole("link", { name: "Jahr", exact: true }).click();
  await expect(chart.getByRole("slider")).toHaveAttribute("max", "11");
  await expect(night(page)).toContainText("6:40Std.");
});

test("doppeltes Senden ändert nichts, und das andere Konto sieht nichts davon", async ({ page, request, browser, baseURL }) => {
  const values = nights(month);
  const key = await open(page, request, values);
  const before = await page.getByRole("main").innerText();
  await sendNights(request, key, values);
  await page.reload();
  await expect(regularity(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Schlafdauer" })).toBeVisible();
  expect(await page.getByRole("main").innerText()).toBe(before);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await other.goto("/trends/schlaf");
  await expect(other.getByRole("heading", { name: "Noch keine Nacht" })).toBeVisible();
  await other.context().close();
});

test("der Mond wird gezeichnet, und ohne Grafikkarte bleibt der einfache stehen", async ({ page, request, browserName, browser, baseURL }) => {
  test.skip(browserName !== "chromium", "das simulierte iPhone hat hier keine Grafikkarte");
  await open(page, request, nights(month));
  await expect(page.locator("canvas")).toHaveAttribute("data-drawn");
  await expect(page.locator("canvas + svg")).toBeHidden();

  const plain = await (await browser.newContext({ baseURL })).newPage();
  await plain.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await open(plain, request, nights(month));
  await expect(plain.locator("canvas + svg")).toBeVisible();
  await plain.context().close();
});

for (const [state, values, segments] of [["mit Phasen", month, 14], ["mit Schnitt", month, 0], ["am Anfang", [400, 480], 0], ["leer", [], 0]] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${state} gut lesbar, auch schmal und mit größter Schrift: ${colorScheme}`, async ({ page, request }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 568 });
      if (values.length) await open(page, request, nights([...values]), "", phases(segments));
      else {
        await signIn(page);
        await page.goto("/trends/schlaf");
        await expect(page.getByRole("heading", { name: "Noch keine Nacht" })).toBeVisible();
        await expect(page.getByRole("region", { name: "Schlafdauer" })).toBeVisible();
      }
      await expectReadable(page, 5);
      await page.addStyleTag({ content: "html { font-size: 51px !important; }" });
      for (const width of [320, 393, 1280]) {
        await page.setViewportSize({ width, height: 700 });
        expect(await overflow(page), String(width)).toBeLessThanOrEqual(0);
        const cut = await page.getByRole("main").evaluate((main) => [...main.querySelectorAll("p, h1, h2, strong, small, dt, dd")].filter((text) => text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).display !== "inline").map((text) => text.textContent));
        expect(cut, String(width)).toEqual([]);
      }
    });
  }
}

const aurora = (page: Page) => page.getByRole("region", { name: "Nächte im Überblick" });
const old = "?ansicht=jahr&tag=2024-12-31";

test("Nordlicht: ein altes Jahr ansehen, eine Nacht wählen und öffnen", async ({ page, request, isMobile }) => {
  await open(page, request, nights(same(10), "2024-12-31"), old, phases(10, "2024-12-31"));
  await expect(aurora(page)).toContainText("10 Nächte");
  await expect(aurora(page)).toContainText("Meist von 23:00 bis 6:20 Uhr");

  const sky = page.getByTestId("nordlicht");
  const place = async () => (await sky.boundingBox())!.y - (await aurora(page).boundingBox())!.y;
  const before = await place();
  const { width } = (await sky.boundingBox())!;
  const position = { x: width - 1, y: 90 };
  await (isMobile ? sky.tap({ position }) : sky.click({ position }));
  await page.mouse.move(0, 0);
  // Auf dem iPhone ist eine Nacht im Jahr nur einen Punkt breit.
  await expect(aurora(page)).toContainText(/Nacht auf den 3[01]\. Dezember 2024/);
  await expect(aurora(page)).toContainText("23:00 bis 6:20 Uhr, 7:00\u00a0Std., tief 1:30");
  expect(await place()).toBe(before);

  const slider = aurora(page).getByRole("slider", { name: "Nacht wählen" });
  await slider.focus();
  await page.keyboard.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", /^Nacht auf den 31\. Dezember 2024: /);
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuetext", /^Nacht auf den 30\. Dezember 2024: /);
  await aurora(page).getByRole("link", { name: "Diese Nacht ansehen" }).click();
  const night = page.getByRole("region", { name: "Phasen dieser Nacht" });
  await expect(night).toContainText("Von 23:00 bis 6:20 Uhr");
  await expect(night.locator("dl")).toHaveText(/Wach\s*0:20\s*REM\s*1:30\s*Kern\s*4:00\s*Tief\s*1:30/);
  await expect(aurora(page)).toHaveCount(0);
  await expect(page.getByTestId("zeitraum")).toContainText("30. Dezember 2024");
});

test("Nordlicht: noch einmal tippen oder Escape hebt die Auswahl auf", async ({ page, request, isMobile }) => {
  await open(page, request, nights(same(3), "2024-12-29"), "?ansicht=woche&tag=2024-12-29", phases(3, "2024-12-29"));
  const sky = page.getByTestId("nordlicht");
  const link = aurora(page).getByRole("link", { name: "Diese Nacht ansehen" });
  for (const shown of [1, 0]) {
    await (isMobile ? sky.tap({ position: { x: 5, y: 90 } }) : sky.click({ position: { x: 5, y: 90 } }));
    await page.mouse.move(0, 0);
    await expect(link).toHaveCount(shown);
  }
  // Die erste Taste wählt die neueste Nacht, auch „nach rechts“.
  await aurora(page).getByRole("slider").focus();
  await page.keyboard.press("ArrowRight");
  await expect(link).toHaveAttribute("href", /2024-12-29$/);
  await page.keyboard.press("Escape");
  await expect(link).toHaveCount(0);
});

test("Nordlicht: ein volles Jahr kommt ganz an, auch über 6000 Phasen", async ({ page, request }) => {
  const minutes = 20;
  const long = phases(300, "2024-12-31").filter(({ phase }) => phase === "deep").flatMap(({ start }) => Array.from({ length: 24 }, (_, index) => {
    const at = (part: number) => new Date(Date.parse(start) + part * minutes * 60_000).toISOString();
    return { phase: index % 2 ? "rem" : "core", start: at(index), end: at(index + 1) };
  }));
  await signIn(page);
  const key = await createKey(page);
  for (const part of [long.slice(0, 3600), long.slice(3600)]) await sendNights(request, key, nights(same(1), "2024-12-31"), part);
  await page.goto(`/trends/schlaf${old}`);
  await expect(aurora(page)).toContainText("300 Nächte");
});

test("Nordlicht: fehlt ohne Phasen und in einem leeren Zeitraum", async ({ page, request }) => {
  await open(page, request, nights(same(20)), "", phases(2, "2024-12-31"));
  await expect(aurora(page)).toHaveCount(0);
  await page.goto("/trends/schlaf?ansicht=tag&tag=2024-12-01");
  await expect(page.getByRole("region", { name: "Schlafdauer" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Phasen dieser Nacht" })).toHaveCount(0);
});

test("Nordlicht: gut lesbar, mit größter Schrift und bei ruhigem Bild", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, request, nights(same(30), "2024-12-31"), "?ansicht=monat&tag=2024-12-31", phases(30, "2024-12-31"));
  await aurora(page).getByRole("slider").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(aurora(page).getByRole("link")).toBeVisible();
  await expectReadable(page, 10);
});

test("Nordlicht: bleibt beim Zurückkehren stehen, und Nächte ohne Phase heißen „Schlaf“", async ({ page, request }) => {
  const plain = phases(3, "2024-12-29").filter(({ phase }) => phase === "core").map((segment) => ({ ...segment, phase: "unspecified" }));
  await open(page, request, nights(same(3), "2024-12-29"), "?ansicht=woche&tag=2024-12-29", plain);
  await expect(aurora(page).getByRole("listitem")).toHaveText(["Schlaf"]);
  const canvas = aurora(page).locator("canvas").first();
  await canvas.evaluate((element) => { element.dataset.same = ""; });
  const refreshed = page.waitForResponse((response) => response.url().includes("/trends/schlaf") && response.request().method() === "GET");
  await page.evaluate(() => { window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")); });
  await (await refreshed).finished();
  await expect(canvas).toHaveAttribute("data-same", "");
});
