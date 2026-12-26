import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, signIn } from "../support/konto";

type Latest = { sleep?: number | null; pulse?: number | null; hrv?: number | null; steps?: number };
const names = { sleep: "sleep_minutes", pulse: "resting_hr", hrv: "hrv_sdnn", steps: "steps" } as const;
const usual = { sleep: 420, pulse: 55, hrv: 60, steps: 8000 };

/** Erfundene Werte: `before` gewöhnliche Tage und dann der Tag, um den es geht. `null` lässt einen Wert weg. */
function days(before: number, latest: Latest = {}, last = shiftDay(localDay(new Date(), "Europe/Berlin"), -1)) {
  const of = (values: Latest, day: string) => Object.entries({ ...usual, ...values }).flatMap(([name, value]) => (value === null ? [] : [{ day, metric: names[name as keyof typeof names], value }]));
  return [...Array.from({ length: before }, (_, index) => of({}, shiftDay(last, index - before))).flat(), ...of(latest, last)];
}
const sendDays = async (request: APIRequestContext, key: string, dailyMetrics: object[]) => {
  const answer = await request.post("/api/ingest", { data: { ...packet, dailyMetrics }, headers: { authorization: `Bearer ${key}` } });
  expect(answer.status()).toBe(200);
};
/** Meldet an, schickt die Werte und öffnet „Heute“. */
async function open(page: Page, request: APIRequestContext, dailyMetrics: object[]) {
  await signIn(page);
  const key = await createKey(page);
  await sendDays(request, key, dailyMetrics);
  await page.goto("/");
  await expect(recovery(page)).toBeVisible();
  await expect(page.getByText("Zuletzt angekommen")).toBeVisible();
  return key;
}
const recovery = (page: Page) => page.getByRole("region", { name: "Erholung" });
const card = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("ein neues Konto sieht, wie viele Tage fehlen, und keine erfundenen Werte", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await expect(recovery(page)).toContainText("Noch keine Werte. Nach 14 Tagen kennt die App deinen Schnitt.");
  await expect(card(page, "Schlaf")).toHaveCount(0);
});

test("mit 13 Vergleichstagen gibt es noch keine Stufe, mit 14 schon", async ({ page, request }) => {
  const key = await open(page, request, days(13, { sleep: 490, pulse: 51 }));
  await expect(recovery(page)).toContainText("Mit dem nächsten kommt deine erste Erholung.");
  await expect(recovery(page)).not.toContainText(/Gut|Normal|Niedrig/);
  await expect(card(page, "Schlaf")).not.toContainText("sonst");

  await sendDays(request, key, days(14, { sleep: 490, pulse: 51 }));
  await page.reload();
  await expect(recovery(page).getByText("Gut", { exact: true })).toBeVisible();
  await expect(recovery(page)).toContainText("Länger geschlafen, ruhigerer Puls.");
  await expect(recovery(page)).toContainText("1 Std. 10 Min. mehr");
});

test("die Werte von gestern mit Abstand zum Schnitt", async ({ page, request }) => {
  await open(page, request, days(20, { sleep: 340, pulse: 60, steps: 5100 }));
  await expect(recovery(page).getByText("Niedrig", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Gestern", exact: true })).toBeVisible();
  await expect(card(page, "Schlaf")).toContainText("5:40Std.");
  await expect(card(page, "Schlaf")).toContainText("1 Std. 20 Min. weniger als sonst");
  await expect(card(page, "Ruhepuls")).toContainText("5 mehr als sonst");
  await expect(card(page, "HRV")).toContainText("Wie sonst");
  await expect(card(page, "Schritte")).toContainText("5.100");
  await expect(card(page, "Schritte").getByRole("img", { name: "Letzte 7 Tage, 7 mit Wert: 5.100 bis 8.000" })).toBeVisible();
});

test("ein fehlender Wert heißt „Kein Wert“ und zählt nicht mit", async ({ page, request }) => {
  await open(page, request, days(20, { sleep: 490, hrv: null }));
  await expect(recovery(page)).toContainText("Länger geschlafen. HRV fehlt und zählt nicht mit.");
  await expect(recovery(page)).toContainText("aus 2 Werten");
  await expect(card(page, "HRV")).toContainText("Kein Wert");
  await expect(card(page, "HRV")).not.toContainText(/\d/);
});

test("fehlen zwei Werte, bleibt die Erholung offen", async ({ page, request }) => {
  await open(page, request, days(20, { sleep: null, hrv: null }));
  await expect(recovery(page).getByText("Offen", { exact: true })).toBeVisible();
  await expect(recovery(page)).toContainText("Für eine Bewertung fehlen Schlaf und HRV.");
});

test("alte Werte tragen ihr Datum und werden nicht als Stand von heute bewertet", async ({ page, request }) => {
  await open(page, request, days(20, { sleep: 490 }, "2026-01-15"));
  await expect(recovery(page).getByText("Offen", { exact: true })).toBeVisible();
  await expect(recovery(page)).toContainText("15. Januar");
  await expect(page.getByRole("region", { name: /15\. Januar/ })).toBeVisible();
  await expect(card(page, "Schlaf")).toContainText("8:10");
});

test("mehrere ungewöhnliche Werte bekommen einen Hinweis mit dem üblichen Bereich", async ({ page, request }) => {
  await open(page, request, days(20, { sleep: 340, pulse: 60 }));
  const hint = page.getByRole("region", { name: "Gestern waren zwei Werte ungewöhnlich" });
  await expect(hint).toBeVisible();
  await expect(hint.getByRole("listitem")).toHaveCount(2);
  await expect(hint.getByRole("listitem").first()).toContainText("1 Std. 20 Min. weniger");
  await expect(hint).toContainText("Sonst 6:45 bis 7:15");
  await expect(hint).not.toContainText("HRV");
});

test("ein einzelner ungewöhnlicher Wert bekommt keinen Hinweis", async ({ page, request }) => {
  await open(page, request, days(20, { sleep: 340 }));
  await expect(page.getByText("ungewöhnlich")).toHaveCount(0);
});

test("doppeltes Senden ändert nichts", async ({ page, request }) => {
  const values = days(14, { sleep: 490 });
  const key = await open(page, request, values);
  const main = page.getByRole("region", { name: "Gestern", exact: true });
  const [first, reason] = [await main.innerText(), await recovery(page).innerText()];
  await sendDays(request, key, values);
  await page.reload();
  await expect(recovery(page)).toBeVisible();
  expect([await main.innerText(), await recovery(page).innerText()]).toEqual([first, reason]);
});

test("mit dem Konto des anderen ist nichts davon zu sehen", async ({ page, browser, baseURL, request }) => {
  await open(page, request, days(20));
  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  await other.goto("/");
  await expect(recovery(other)).toContainText("Noch keine Werte.");
  await expect(card(other, "Schlaf")).toHaveCount(0);
  await other.context().close();
});

test("ohne Grafikkarte steht die Stufe auf einer einfarbigen Scheibe", async ({ page, request }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page, request, days(20, { sleep: 490 }));
  await expect(recovery(page).getByText("Gut", { exact: true })).toBeVisible();
  await expect(recovery(page).locator("canvas")).not.toHaveAttribute("data-drawn");
  expect(await recovery(page).locator("canvas").evaluate((canvas) => getComputedStyle(canvas.parentElement!).boxShadow)).toContain("48px");
  expect(errors).toEqual([]);
});

test("nimmt iOS der App die Grafikkarte weg, zeichnet sie sich danach neu", async ({ page, request, browserName }) => {
  test.skip(browserName !== "chromium", "das simulierte iPhone hat hier keine Grafikkarte");
  await open(page, request, days(20));
  const form = recovery(page).locator("canvas");
  await expect(form).toHaveAttribute("data-drawn");
  await form.evaluate((canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext("webgl")!.getExtension("WEBGL_lose_context")!;
    canvas.addEventListener("webglcontextlost", () => setTimeout(() => extension.restoreContext(), 700), { once: true });
    extension.loseContext();
  });
  await expect(form).not.toHaveAttribute("data-drawn");
  await expect(form).toHaveAttribute("data-drawn");
});

test("mit „Bewegung reduzieren“ steht die Form still", async ({ page, request, browserName }) => {
  test.skip(browserName !== "chromium", "das simulierte iPhone hat hier keine Grafikkarte");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, request, days(20, { sleep: 490 }));
  await expect(recovery(page).locator("canvas")).toHaveAttribute("data-drawn");
  await page.waitForTimeout(700);
  const first = await recovery(page).screenshot();
  await page.waitForTimeout(500);
  expect(first.equals(await recovery(page).screenshot())).toBe(true);
});

for (const [state, values] of [["bewertet", days(20, { sleep: 340, pulse: 60, hrv: null })], ["gesammelt", days(5)], ["alt", days(20, {}, "2026-01-15")]] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${state} ist gut lesbar, auch auf kleinen Bildschirmen und mit größter Schrift: ${colorScheme}`, async ({ page, request }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 568 });
      await open(page, request, values);
      await expectReadable(page, 15);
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
