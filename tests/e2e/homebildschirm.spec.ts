import { expect, test } from "@playwright/test";
import { signIn } from "../support/konto";

test.use({ serviceWorkers: "allow" });

/** Breite und Höhe stehen in jeder PNG-Datei an derselben Stelle. */
const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test("lässt sich als App auf den Home-Bildschirm legen", async ({ page, request }) => {
  await page.goto("/anmelden");
  const manifest = await (await request.get((await page.locator("link[rel=manifest]").getAttribute("href"))!)).json();
  expect(manifest).toMatchObject({ name: "Health Tracker", short_name: "Tracker", start_url: "/", scope: "/", display: "standalone", lang: "de" });
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const { src, sizes } of manifest.icons) {
    const icon = await request.get(src);
    expect(icon.headers()["content-type"]).toBe("image/png");
    expect(size(await icon.body()).join("x")).toBe(sizes);
  }
  const apple = await request.get((await page.locator("link[rel=apple-touch-icon]").getAttribute("href"))!);
  const png = await apple.body();
  expect(size(png)).toEqual([180, 180]);
  // Farbtyp 2 heißt: ohne Transparenz. Durchsichtige Stellen macht iOS schwarz.
  expect(png[25]).toBe(2);
  await expect(page.locator("meta[name=apple-mobile-web-app-title]")).toHaveAttribute("content", "Tracker");
  await expect(page.locator("meta[name=viewport]")).toHaveAttribute("content", /viewport-fit=cover/);
});

test("ohne Internet erscheint eine Erklärung, danach geht es weiter", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright kann nur Chromium samt Service Worker vom Netz trennen");
  await signIn(page);
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((done) => navigator.serviceWorker.addEventListener("controllerchange", done, { once: true }));
  });
  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "Keine Internetverbindung" })).toBeVisible();
  await page.goto("/trends");
  await expect(page.getByRole("heading", { level: 1, name: "Keine Internetverbindung" })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("link", { name: "Noch einmal versuchen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trends" })).toBeVisible();
});

test("auf dem Gerät bleibt nur die Offline-Seite gespeichert, keine persönliche", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "einmal prüfen reicht");
  await signIn(page);
  await page.goto("/");
  const stored = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const found: string[] = [];
    for (const name of await caches.keys()) for (const { url } of await (await caches.open(name)).keys()) found.push(new URL(url).pathname);
    return found;
  });
  expect(stored).toEqual(["/offline.html"]);
});
