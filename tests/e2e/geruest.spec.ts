import { type Page, expect, test } from "@playwright/test";
import { areas, moduleHref } from "../../ui/bereiche";
import { contrast } from "../support/contrast";
import { expectReadable, signIn } from "../support/konto";

const nav = (page: Page) => page.getByRole("navigation", { name: "Bereiche" });
const tab = (page: Page, name: string) => nav(page).getByRole("link", { name, exact: true });
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const account = (page: Page) => page.getByRole("link", { name: "Konto", exact: true });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const modulePages = areas.flatMap((area) => area.modules.filter(({ href }) => !href).map((module) => ({ area, module, path: moduleHref(area, module) })));

/** Die größte Schrift aus den Bedienungshilfen des iPhones macht aus 16 Punkten 51. */
const LARGEST = "html { font-size: 51px !important; }";

test("alle Bereiche und Module brauchen eine Anmeldung", async ({ request }) => {
  for (const path of [...areas.map(({ href }) => href), ...modulePages.map(({ path }) => path)]) {
    const answer = await request.get(path);
    expect(answer.url(), path).toMatch(/\/anmelden$/);
  }
});

test("alle fünf Bereiche sind erreichbar, und man sieht, wo man ist", async ({ page }) => {
  await signIn(page);
  await expect(nav(page).getByRole("link")).toHaveCount(5);
  await expect(nav(page).locator("[aria-current]")).toHaveCount(0);
  for (const { name, href } of [...areas, areas[0]!]) {
    await tab(page, name).click();
    await expect(title(page, name)).toBeVisible();
    await expect(page).toHaveURL(href);
    await expect(page).toHaveTitle(`${name} – Health Tracker`);
    await expect(tab(page, name)).toHaveAttribute("aria-current", "page");
    await expect(nav(page).locator("[aria-current]")).toHaveCount(1);
  }
  await account(page).click();
  await expect(title(page, "Konto")).toBeVisible();
});

test("nach dem Zurückgehen ist kein falscher Bereich markiert", async ({ page }) => {
  await page.goto("/bausteine");
  await tab(page, "Trends").click();
  await expect(title(page, "Anmelden")).toBeVisible();
  await page.goBack();
  await expect(title(page, "Bausteine")).toBeVisible();
  await expect(nav(page).locator("[data-marked]")).toHaveCount(0);
});

test("nur mit der Tastatur: direkt zum Inhalt und in jeden Bereich", async ({ page, browserName }) => {
  await signIn(page);
  await page.goto("/");
  const skip = page.getByRole("link", { name: "Zum Inhalt" });
  // Safari springt mit Tab nur zu Links, wenn man es einschaltet. Dort setzen wir den Fokus selbst.
  if (browserName === "chromium") await page.keyboard.press("Tab");
  else await skip.focus();
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("#inhalt")).toBeFocused();
  for (const { name } of areas) {
    await tab(page, name).focus();
    expect(await tab(page, name).evaluate((link) => getComputedStyle(link).outlineStyle)).toBe("solid");
    await page.keyboard.press("Enter");
    await expect(title(page, name)).toBeVisible();
    await expect(tab(page, name)).toBeFocused();
  }
});

for (const { area, module, path } of modulePages) {
  test(`Modul ${module.name}: hin und zurück`, async ({ page }) => {
    await signIn(page);
    await page.goto(area.href);
    await page.getByRole("main").getByRole("link", { name: module.name }).click();
    await expect(title(page, module.name)).toBeVisible();
    await expect(page).toHaveURL(path);
    await expect(tab(page, area.name)).toHaveAttribute("aria-current", "page");
    for (const point of module.points) await expect(page.getByText(point, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: `Zurück zu ${area.name}` }).click();
    await expect(title(page, area.name)).toBeVisible();
  });
}

test("fertige Module öffnen sich über ihre Kachel, der Bereich bleibt markiert", async ({ page }) => {
  await signIn(page);
  for (const [name, path] of [["Tagebuch", "/tagebuch"], ["Atemübung", "/eintragen/atemuebung"], ["Ernährung", "/eintragen/ernaehrung"]] as const) {
    await page.goto("/eintragen");
    const tile = page.getByRole("main").getByRole("link", { name, exact: true });
    await expect(tile).not.toContainText("Stufe");
    await tile.click();
    await expect(title(page, name)).toBeVisible();
    await expect(page).toHaveURL(path);
    await expect(tab(page, "Eintragen")).toHaveAttribute("aria-current", "page");
  }
});

test("unbekannte Adressen führen zurück in die App", async ({ page }) => {
  await signIn(page);
  for (const path of ["/gibt-es-nicht", "/trends/gibt-es-nicht"]) {
    expect((await page.goto(path))!.status()).toBe(404);
    await expect(title(page, "Seite nicht gefunden")).toBeVisible();
  }
  await page.getByRole("link", { name: "Zu Heute" }).click();
  await expect(title(page, "Heute")).toBeVisible();
});

test("die Leiste bleibt sichtbar und verdeckt nichts", async ({ page }) => {
  await signIn(page);
  for (const path of ["/", "/trends", "/konto", "/trends/herz", "/trends/jahresrueckblick"]) {
    await page.goto(path);
    const top = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const bar = (await nav(page).boundingBox())!;
    expect(bar.y + bar.height <= top.y || bar.y >= top.y + top.height, path).toBe(true);
    // Werte ersetzen ihre Platzhalter erst nach dem Laden. Wird die Seite dabei länger, noch einmal ans Ende scrollen.
    await expect(async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(nav(page)).toBeInViewport({ ratio: 1 });
      const end = await page.getByRole("main").evaluate((main) => {
        const style = getComputedStyle(main);
        return main.getBoundingClientRect().bottom - parseFloat(style.paddingBottom);
      });
      const after = (await nav(page).boundingBox())!;
      expect(end <= after.y || after.y < 100, path).toBe(true);
    }).toPass({ timeout: 5_000 });
  }
});

test("Ziele sind auf dem iPhone groß genug zum Tippen", async ({ page, isMobile }) => {
  test.skip(!isMobile, "gilt für Finger");
  await signIn(page);
  for (const path of ["/", "/trends", "/trends/herz", "/trends/jahresrueckblick"]) {
    await page.goto(path);
    await expect(nav(page)).toBeVisible();
    for (const link of await page.getByRole("link").filter({ visible: true }).all()) {
      const box = (await link.boundingBox())!;
      if (box.y < 0) continue; // „Zum Inhalt“ erscheint erst mit der Tastatur.
      expect(Math.min(box.width, box.height), `${path}: ${await link.textContent()}`).toBeGreaterThanOrEqual(44);
    }
  }
});

for (const width of [320, 393, 832, 1280]) {
  test(`größte Schrift bei ${width} Punkten Breite: nichts ragt heraus`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await signIn(page);
    for (const path of [...areas.map(({ href }) => href), "/eintragen/gewohnheiten", "/labor/zusammenhaenge"]) {
      await page.goto(path);
      await page.addStyleTag({ content: LARGEST });
      expect(await overflow(page), path).toBeLessThanOrEqual(0);
      for (const { name } of areas) {
        await expect(tab(page, name)).toBeInViewport({ ratio: 0.99 });
        const cut = await tab(page, name).evaluate((link) => [link, ...link.querySelectorAll("*")].some((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== "inline"));
        expect(cut, `${path}: ${name} ist abgeschnitten`).toBe(false);
      }
    }
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`Bereiche und Module sind gut lesbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await signIn(page);
    for (const path of ["/trends", "/eintragen", "/labor", "/wir", "/trends/herz", "/trends/jahresrueckblick", "/gibt-es-nicht"]) {
      await page.goto(path);
      // Werte ersetzen ihre Platzhalter erst nach dem Laden.
      await expect(page.getByRole("main").getByText("Lädt", { exact: true })).toHaveCount(0);
      await expectReadable(page, 2);
    }
  });

  test(`Beschriftung der Leiste bleibt über jedem Inhalt lesbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await signIn(page);
    await page.goto("/trends");
    const glass = await nav(page).evaluate((bar) => getComputedStyle(bar).backgroundColor);
    const [, r, g, b, alpha = "1"] = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/.exec(glass)!;
    for (const behind of [0, 255]) {
      const mixed = `rgb(${[r, g, b].map((c) => Math.round(Number(alpha) * Number(c) + (1 - Number(alpha)) * behind)).join(", ")})`;
      for (const { name } of areas) {
        const color = await tab(page, name).evaluate((link) => getComputedStyle(link).color);
        expect(contrast(color, mixed), `${name} über ${behind}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
}

test("mit „Bewegung reduzieren“ bewegt sich nichts", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await page.goto("/wir");
  await expect(title(page, "Wir")).toBeVisible();
  const moving = await page.evaluate(() => document.getAnimations().filter((animation) => Number(animation.effect?.getComputedTiming().duration) > 1).length);
  expect(moving).toBe(0);
});

test("lädt ohne Fehler in der Konsole", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page);
  for (const { href, name } of areas) {
    await page.goto(href, { waitUntil: "networkidle" });
    await expect(title(page, name)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("wer von einem Bereich zum Anmelden geschickt wurde, kommt danach hinein", async ({ page }) => {
  await page.goto("/bausteine");
  await tab(page, "Trends").click();
  await expect(title(page, "Anmelden")).toBeVisible();
  await page.getByLabel("E-Mail").fill(`weiter-${Date.now()}-${Math.random()}@example.test`);
  await page.getByLabel("Passwort").fill("richtiges-passwort");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(title(page, "Heute")).toBeVisible();
  await tab(page, "Trends").click();
  await expect(title(page, "Trends")).toBeVisible();
});
