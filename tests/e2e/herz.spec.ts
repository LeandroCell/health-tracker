import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, signIn } from "../support/konto";

const YESTERDAY = shiftDay(localDay(new Date(), "Europe/Berlin"), -1);
/** Erfundene Werte an aufeinanderfolgenden Tagen, der letzte am Tag `last`. `null` heißt: Uhr nicht getragen. */
const values = (metric: string, list: (number | null)[], last = YESTERDAY) =>
  list.flatMap((value, index) => (value === null ? [] : [{ day: shiftDay(last, index - list.length + 1), metric, value }]));
const pulse = (list: (number | null)[], last?: string) => values("resting_hr", list, last);
const hrv = (list: (number | null)[], last?: string) => values("hrv_sdnn", list, last);
/** 14 Tage um 54 herum, dazu der gezeigte Tag. „Wie sonst“ heißen damit 52 bis 56. */
const fortnight = (last: number) => [...Array.from({ length: 14 }, (_, index) => (index % 2 ? 56 : 52)), last];
const weekday = (day: string) => new Intl.DateTimeFormat("de-DE", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

async function send(request: APIRequestContext, key: string, dailyMetrics: object[]) {
  const answer = await request.post("/api/ingest", { data: { ...packet, dailyMetrics }, headers: { authorization: `Bearer ${key}` } });
  expect(answer.status()).toBe(200);
}
async function open(page: Page, request: APIRequestContext, dailyMetrics: object[], query = "") {
  await signIn(page);
  const key = await createKey(page);
  await send(request, key, dailyMetrics);
  await page.goto(`/trends/herz${query}`);
  await expect(head(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Ruhepuls", exact: true })).toBeVisible();
  return key;
}
const head = (page: Page) => page.getByRole("region", { name: "Dein Ruhepuls" });
const range = (page: Page) => page.getByRole("region", { name: "Dein Bereich" });
/** Ohne Werte heißt das Diagramm im Verlauf auch „HRV“. Der Abschnitt steht davor. */
const hrvRegions = (page: Page) => page.getByRole("region", { name: "HRV", exact: true });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const strokes = (page: Page) => head(page).getByRole("img").locator("i");

test("ohne Anmeldung geht es zur Anmeldung", async ({ request }) => {
  expect((await request.get("/trends/herz")).url()).toMatch(/\/anmelden$/);
});

test("über Trends hin und zurück, die Kachel nennt keine Stufe mehr", async ({ page }) => {
  await signIn(page);
  await page.goto("/trends");
  const link = page.getByRole("main").getByRole("link", { name: "Herz und Körper" });
  await expect(link).not.toContainText("Stufe");
  await expect(link).toContainText("Ruhepuls und HRV");
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "Herz und Körper" })).toBeVisible();
  await expect(page).toHaveTitle("Herz und Körper – Health Tracker");
  await page.getByRole("link", { name: "Zurück zu Trends" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trends" })).toBeVisible();
});

test("ein neues Konto sieht keine erfundenen Zahlen", async ({ page }) => {
  await signIn(page);
  await page.goto("/trends/herz");
  await expect(head(page).getByRole("heading", { name: "Noch kein Herzwert" })).toBeVisible();
  await expect(head(page)).toContainText("Der Kurzbefehl auf dem iPhone schickt deine Herzwerte.");
  await expect(head(page).getByRole("link", { name: "Zum Konto" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Ruhepuls", exact: true })).toContainText("Keine Werte");
  await expect(page.getByRole("main")).not.toContainText(/\d\s*(pro Min\.|ms)/);
  await expect(range(page)).toHaveCount(0);
  await expect(hrvRegions(page)).toHaveCount(1);
  await expect(page.getByRole("main")).toContainText("VO₂max, Blutsauerstoff, Temperatur und Blutdruck kommen später dazu.");
});

test("ab 14 Tagen der Vergleich mit dem eigenen Schnitt, der Bereich und der Takt", async ({ page, request }) => {
  await open(page, request, [...pulse(fortnight(60)), ...hrv([...Array.from({ length: 14 }, (_, index) => (index % 2 ? 50 : 40)), 45])]);
  await expect(head(page)).toContainText("Gestern");
  await expect(head(page)).toContainText("60pro Min.");
  await expect(head(page)).toContainText("6 mehr als sonst");
  await expect(head(page).getByRole("img")).toHaveAttribute("aria-label", "Gestern: 60 Schläge pro Minute, sonst 54");
  await expect(head(page)).toContainText("So oft schlägt dein Herz in Ruhe in zehn Sekunden.");
  await expect(range(page)).toContainText("52 bis 56pro Min.");
  await expect(range(page)).toContainText("In diesem Bereich liegt dein Ruhepuls meistens.");
  await expect(range(page).getByRole("img")).toHaveAttribute("aria-label", "Letzte 30 Tage, 15 mit Wert: 52 bis 60");
  const section = hrvRegions(page).first();
  await expect(section).toContainText("45ms");
  await expect(section).toContainText("Wie sonst");
  await expect(section).toContainText("Apple misst sie über den Tag.");
  await expect(section.getByRole("img")).toHaveAttribute("aria-label", "Letzte 30 Tage, 15 mit Wert: 40 bis 50");
});

test("ein Ruhepuls im eigenen Bereich heißt „Wie sonst“", async ({ page, request }) => {
  await open(page, request, pulse(fortnight(55)));
  await expect(head(page)).toContainText("Wie sonst");
  await expect(head(page).getByRole("img")).toHaveAttribute("aria-label", "Gestern: 55 Schläge pro Minute, sonst 54");
});

test("mit zu wenigen Tagen steht da, was noch fehlt", async ({ page, request }) => {
  const key = await open(page, request, pulse([55, 57, 56]));
  await expect(head(page)).toContainText("Noch 11 Tage, dann kennt die App deinen Schnitt");
  await expect(head(page).getByRole("img")).toHaveAttribute("aria-label", "Gestern: 56 Schläge pro Minute");
  await expect(head(page)).not.toContainText("Sonst");
  await expect(range(page)).toContainText("Noch 11 Tage, dann siehst du, in welchem Bereich dein Ruhepuls meistens liegt.");
  await expect(range(page).getByRole("img")).toHaveAttribute("aria-label", "Letzte 30 Tage, 3 mit Wert: 55 bis 57");
  await expect(hrvRegions(page).first()).toContainText("Zur HRV gibt es noch keinen Wert.");

  await send(request, key, pulse([...Array<number>(12).fill(55), 56], YESTERDAY));
  await page.reload();
  await expect(head(page)).toContainText("Noch 1 Tag, dann kennt die App deinen Schnitt");

  await send(request, key, pulse([55], shiftDay(YESTERDAY, -13)));
  await page.reload();
  await expect(head(page)).toContainText("Alle 14 Tage sind da. Ab dem nächsten kennt die App deinen Schnitt");
  await expect(range(page)).toContainText("Alle 14 Tage sind da. Ab dem nächsten siehst du, in welchem Bereich dein Ruhepuls meistens liegt.");
});

test("mit nur einem Tag gibt es noch keine Punkte", async ({ page, request }) => {
  await open(page, request, pulse([55]));
  await expect(head(page)).toContainText("Noch 13 Tage");
  await expect(range(page)).toBeVisible();
  await expect(range(page).getByRole("img")).toHaveCount(0);
});

test("nur HRV: Der Ruhepuls fehlt noch, die HRV steht da", async ({ page, request }) => {
  await open(page, request, hrv([45, 48]));
  await expect(head(page).getByRole("heading", { name: "Noch kein Ruhepuls" })).toBeVisible();
  await expect(head(page).getByRole("img")).toHaveCount(0);
  await expect(range(page)).toHaveCount(0);
  const section = hrvRegions(page).first();
  await expect(section).toContainText("Gestern");
  await expect(section).toContainText("48ms");
  await expect(section).toContainText("Noch 12 Tage, dann kennt die App deinen Schnitt");
});

test("ein Wert älter als gestern nennt seinen Tag", async ({ page, request }) => {
  const day = shiftDay(YESTERDAY, -2);
  const key = await open(page, request, pulse([54, 56], day));
  await expect(head(page)).toContainText(weekday(day));
  await expect(head(page)).not.toContainText("Gestern");

  // Ein noch älterer Wert ändert den gezeigten Tag nicht.
  await send(request, key, pulse([50], "2026-01-15"));
  await page.reload();
  await expect(head(page)).toContainText(weekday(day));
});

test("alte Werte tragen ihr Datum", async ({ page, request }) => {
  await open(page, request, [...pulse([54, 56], "2026-01-15"), ...hrv([40], "2026-01-14")]);
  await expect(head(page)).toContainText(/15\. Januar/);
  await expect(range(page).getByRole("img")).toHaveAttribute("aria-label", /^30 Tage bis 15\. Januar/);
  await expect(hrvRegions(page).first()).toContainText(/14\. Januar/);
});

test("der Verlauf zeigt Ruhepuls und HRV im gewählten Zeitraum", async ({ page, request }) => {
  await open(page, request, [...pulse([54, 56], "2026-01-15"), ...hrv([40, 50], "2026-01-15")], "?ansicht=woche&tag=2026-01-14");
  await expect(page.getByRole("region", { name: "Ruhepuls", exact: true })).toContainText("55 pro Min.");
  await expect(page.getByRole("region", { name: "HRV, Apple" })).toContainText("45 ms");
  await expect(page.getByRole("region", { name: "HRV, Garmin" })).toHaveCount(0);
});

test("die Striche leuchten beim Öffnen einmal auf, mit „Bewegung reduzieren“ stehen alle still da", async ({ page, request, browser, baseURL }) => {
  await open(page, request, pulse(fortnight(60)));
  await expect(strokes(page)).toHaveCount(19);
  // Nur die obere Zeile bewegt sich, und jeder Strich genau einmal.
  const moving = await strokes(page).evaluateAll((all) => all.map((stroke) => [getComputedStyle(stroke).animationName, getComputedStyle(stroke).animationIterationCount]));
  expect(moving.slice(0, 10).every(([name, count]) => name !== "none" && count === "1")).toBe(true);
  expect(moving.slice(10).every(([name]) => name === "none")).toBe(true);

  const calm = await (await browser.newContext({ baseURL, reducedMotion: "reduce" })).newPage();
  await open(calm, request, pulse(fortnight(60)));
  await expect(strokes(calm)).toHaveCount(19);
  const shown = await strokes(calm).evaluateAll((all) => all.map((stroke) => [getComputedStyle(stroke).opacity, stroke.getAnimations().length]));
  expect(shown).toEqual(Array(19).fill(["1", 0]));
  await calm.context().close();
});

test("doppeltes Senden ändert nichts, und das andere Konto sieht nichts davon", async ({ page, request, browser, baseURL }) => {
  const list = [...pulse(fortnight(60)), ...hrv([40, 45])];
  const key = await open(page, request, list);
  const before = await page.getByRole("main").innerText();
  await send(request, key, list);
  await page.reload();
  await expect(range(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Ruhepuls", exact: true })).toBeVisible();
  expect(await page.getByRole("main").innerText()).toBe(before);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await other.goto("/trends/herz");
  await expect(head(other).getByRole("heading", { name: "Noch kein Herzwert" })).toBeVisible();
  await expect(range(other)).toHaveCount(0);
  await expect(other.getByRole("main")).not.toContainText(/\d\s*(pro Min\.|ms)/);
  await other.context().close();
});

for (const [state, list] of [["mit Schnitt", [...pulse(fortnight(60)), ...hrv([40, 45, 50])]], ["am Anfang", pulse([55, 57])], ["nur HRV", hrv([45, 48])], ["leer", []]] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${state} gut lesbar, auch schmal und mit größter Schrift: ${colorScheme}`, async ({ page, request }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 568 });
      if (list.length) await open(page, request, [...list]);
      else {
        await signIn(page);
        await page.goto("/trends/herz");
        await expect(head(page).getByRole("heading", { name: "Noch kein Herzwert" })).toBeVisible();
        await expect(page.getByRole("region", { name: "Ruhepuls", exact: true })).toBeVisible();
      }
      await expectReadable(page, list.length ? 5 : 3);
      await page.addStyleTag({ content: "html { font-size: 51px !important; }" });
      for (const width of [320, 393, 1280]) {
        await page.setViewportSize({ width, height: 700 });
        expect(await overflow(page), String(width)).toBeLessThanOrEqual(0);
        const cut = await page.getByRole("main").evaluate((main) => [...main.querySelectorAll("p, h1, h2, strong, small, span")].filter((text) => text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).display !== "inline").map((text) => text.textContent));
        expect(cut, String(width)).toEqual([]);
      }
    });
  }
}
