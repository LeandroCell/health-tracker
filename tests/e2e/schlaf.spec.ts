import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, signIn } from "../support/konto";

const YESTERDAY = shiftDay(localDay(new Date(), "Europe/Berlin"), -1);
/** Erfundene Nächte an aufeinanderfolgenden Tagen. `null` heißt: Uhr nicht getragen. */
const nights = (values: (number | null)[], last = YESTERDAY) =>
  values.flatMap((value, index) => (value === null ? [] : [{ day: shiftDay(last, index - values.length + 1), metric: "sleep_minutes", value }]));
const same = (count: number) => Array<number>(count).fill(420);

async function sendNights(request: APIRequestContext, key: string, dailyMetrics: object[]) {
  const answer = await request.post("/api/ingest", { data: { ...packet, dailyMetrics }, headers: { authorization: `Bearer ${key}` } });
  expect(answer.status()).toBe(200);
}
async function open(page: Page, request: APIRequestContext, dailyMetrics: object[], query = "") {
  await signIn(page);
  const key = await createKey(page);
  await sendNights(request, key, dailyMetrics);
  await page.goto(`/trends/schlaf${query}`);
  await expect(night(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Schlafdauer" })).toBeVisible();
  return key;
}
const night = (page: Page) => page.getByRole("region", { name: "Deine Nächte" });
const balance = (page: Page) => page.getByRole("region", { name: "Schlafkonto" });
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

for (const [state, values] of [["mit Schnitt", month], ["am Anfang", [400, 480]], ["leer", []]] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${state} gut lesbar, auch schmal und mit größter Schrift: ${colorScheme}`, async ({ page, request }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 568 });
      if (values.length) await open(page, request, nights([...values]));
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
        const cut = await page.getByRole("main").evaluate((main) => [...main.querySelectorAll("p, h1, h2, strong, small")].filter((text) => text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).display !== "inline").map((text) => text.textContent));
        expect(cut, String(width)).toEqual([]);
      }
    });
  }
}
