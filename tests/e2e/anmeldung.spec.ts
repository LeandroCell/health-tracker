import { randomUUID } from "node:crypto";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import { contrast } from "../support/contrast";

// Erfundene Konten. „mit-…“ hat schon eine Code-App, siehe tests/support/anmeldung-server.mjs.
const PASSWORD = "richtiges-passwort";
const CODE = "123456";
const newAccount = () => `ohne-${randomUUID()}@example.test`;
const accountWithApp = () => `mit-${randomUUID()}@example.test`;

async function enterPassword(page: Page, email: string, password = PASSWORD) {
  await page.goto("/anmelden");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
}

async function enterCode(page: Page, code = CODE) {
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Weiter" }).click();
}

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const problem = (page: Page) => page.getByRole("main").getByRole("alert");

test("anmelden mit Passwort und Code, dann abmelden", async ({ page }) => {
  const email = accountWithApp();
  await enterPassword(page, email);
  await expect(heading(page, "Code eingeben")).toBeVisible();
  await enterCode(page);
  await expect(heading(page, "Konto")).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(heading(page, "Anmelden")).toBeVisible();
  await page.goto("/konto");
  await expect(page).toHaveURL("/anmelden");
});

test("beim ersten Mal die Code-App einrichten", async ({ page }) => {
  await enterPassword(page, newAccount());
  await expect(heading(page, "Code-App einrichten")).toBeVisible();
  await page.getByRole("button", { name: "QR-Code anzeigen" }).click();
  const image = page.getByRole("img", { name: "QR-Code für die Code-App" });
  await expect(image).toBeVisible();
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText("TESTGEHEIMNIS")).toBeVisible();
  await expect(page.getByRole("link", { name: "In Code-App öffnen" })).toHaveAttribute("href", /^otpauth:\/\/totp\//);
  await enterCode(page);
  await expect(heading(page, "Konto")).toBeVisible();
});

test("abgebrochenes Einrichten lässt sich neu beginnen", async ({ page }) => {
  await enterPassword(page, newAccount());
  await page.getByRole("button", { name: "QR-Code anzeigen" }).click();
  await expect(page.getByText("TESTGEHEIMNIS")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "QR-Code anzeigen" }).click();
  await expect(page.getByText("TESTGEHEIMNIS")).toBeVisible();
  await enterCode(page);
  await expect(heading(page, "Konto")).toBeVisible();
});

test("nur mit Passwort gibt es kein Konto und keine neue Code-App", async ({ page }) => {
  await enterPassword(page, accountWithApp());
  await expect(heading(page, "Code eingeben")).toBeVisible();
  for (const path of ["/konto", "/anmelden", "/anmelden/einrichten"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/anmelden/code");
  }
});

test("ohne Anmeldung führt jede Seite zum Anmelden", async ({ page }) => {
  for (const path of ["/konto", "/anmelden/code", "/anmelden/einrichten"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/anmelden");
  }
});

test("falsches Passwort: verrät nicht, ob es das Konto gibt, und behält die E-Mail", async ({ page }) => {
  await enterPassword(page, "mit-jemand@example.test", "falsch");
  await expect(problem(page)).toHaveText("E-Mail oder Passwort stimmt nicht.");
  await expect(page.getByLabel("E-Mail")).toHaveValue("mit-jemand@example.test");
  await expect(page.getByLabel("Passwort")).toHaveValue("");
});

test("falscher Code: Meldung, danach klappt der richtige", async ({ page }) => {
  await enterPassword(page, accountWithApp());
  await enterCode(page, "000000");
  await expect(problem(page)).toHaveText("Der Code stimmt nicht oder ist abgelaufen. Nimm den nächsten aus der App.");
  await enterCode(page, "123 456");
  await expect(heading(page, "Konto")).toBeVisible();
});

test("zu viele Versuche und Störungen werden erklärt", async ({ page }) => {
  await enterPassword(page, "gesperrt@example.test");
  await expect(problem(page)).toHaveText("Zu viele Versuche. Warte ein paar Minuten.");
  await enterPassword(page, "stoerung@example.test");
  await expect(problem(page)).toHaveText("Die Anmeldung ist gerade nicht erreichbar. Versuch es später noch einmal.");
});

test("Wechsel des Kontos ist auch vor dem Code möglich", async ({ page }) => {
  await enterPassword(page, accountWithApp());
  await page.getByRole("button", { name: "Mit anderem Konto anmelden" }).click();
  await expect(heading(page, "Anmelden")).toBeVisible();
});

test("Cookies der Anmeldung sind für Skripte im Browser unsichtbar", async ({ page, context }) => {
  await enterPassword(page, accountWithApp());
  await enterCode(page);
  await expect(heading(page, "Konto")).toBeVisible();
  const cookies = (await context.cookies()).filter(({ name }) => name.startsWith("sb-"));
  expect(cookies.length).toBeGreaterThan(0);
  for (const { httpOnly, sameSite, expires } of cookies) {
    expect({ httpOnly, sameSite }).toEqual({ httpOnly: true, sameSite: "Lax" });
    expect(expires).toBeLessThan(Date.now() / 1000 + 31 * 24 * 3600);
  }
  expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");
});

const sessionCookie = async (context: BrowserContext) => (await context.cookies()).filter(({ name }) => name.startsWith("sb-")).map(({ value }) => value).join("");

async function signInCompletely(page: Page, email: string) {
  await enterPassword(page, email);
  await enterCode(page);
  await expect(heading(page, "Konto")).toBeVisible();
}

test("abgelaufene Anmeldung wird unbemerkt erneuert, der zweite Faktor bleibt", async ({ page, context }) => {
  await signInCompletely(page, `mit-kurz-${randomUUID()}@example.test`);
  const before = await sessionCookie(context);
  await page.reload();
  await expect(heading(page, "Konto")).toBeVisible();
  expect(await sessionCookie(context)).not.toBe(before);
});

test("Störung bei Supabase: kurze Wartezeit, klare Meldung, danach weiter angemeldet", async ({ page, request }) => {
  const email = `mit-kurz-${randomUUID()}@example.test`;
  const setBroken = (broken: boolean) => request.post("http://localhost:3211/auth/v1/stoerung", { data: { email, broken } });
  await signInCompletely(page, email);
  await setBroken(true);
  await page.goto("/konto");
  await expect(heading(page, "Gerade nicht erreichbar")).toBeVisible({ timeout: 12_000 });
  await expect(page).toHaveURL("/konto");
  await page.goto("/");
  await expect(heading(page, "Health Tracker")).toBeVisible();
  await setBroken(false);
  await page.goto("/konto");
  await expect(heading(page, "Konto")).toBeVisible();
});

test("Störung beim Absenden des Codes wird erklärt", async ({ page, request }) => {
  const email = accountWithApp();
  await enterPassword(page, email);
  await expect(heading(page, "Code eingeben")).toBeVisible();
  await request.post("http://localhost:3211/auth/v1/stoerung", { data: { email, broken: true } });
  await enterCode(page);
  await expect(problem(page)).toHaveText("Die Anmeldung ist gerade nicht erreichbar. Versuch es später noch einmal.");
});

test("Abmelden gilt nur für das eigene Gerät", async ({ page, browser, baseURL }) => {
  const email = accountWithApp();
  const other = await (await browser.newContext({ baseURL })).newPage();
  await signInCompletely(page, email);
  await signInCompletely(other, email);
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(heading(page, "Anmelden")).toBeVisible();
  await other.reload();
  await expect(heading(other, "Konto")).toBeVisible();
  await other.context().close();
});

test("mit der Tastatur bedienbar: der Fokus geht nicht verloren", async ({ page }) => {
  const focused = () => page.evaluate(() => document.activeElement?.textContent);
  await enterPassword(page, "niemand@example.test", "falsch");
  await expect(problem(page)).toBeVisible();
  await page.getByLabel("Passwort").fill("falsch");
  await page.getByRole("button", { name: "Anmelden", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Passwort")).toHaveValue("");
  await expect(problem(page)).toBeVisible();
  expect(await focused()).toBe("Anmelden");
  await expect(page.getByLabel("Passwort")).toHaveAccessibleDescription("E-Mail oder Passwort stimmt nicht.");

  await enterPassword(page, newAccount());
  await page.getByRole("button", { name: "QR-Code anzeigen" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("TESTGEHEIMNIS")).toBeVisible();
  expect(await focused()).toContain("Scanne den Code");
});

test("gefälschtes Cookie öffnet nichts", async ({ page, context, baseURL }) => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const expires_at = Math.floor(Date.now() / 1000) + 3600;
  const access_token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: randomUUID(), aal: "aal2", role: "authenticated", exp: expires_at })}.${part({})}`;
  const session = { access_token, refresh_token: "erfunden", token_type: "bearer", expires_in: 3600, expires_at, user: {} };
  await context.addCookies([{ name: "sb-localhost-auth-token", value: `base64-${part(session)}`, url: baseURL! }]);
  await page.goto("/konto");
  await expect(page).toHaveURL("/anmelden");
});

test("Seiten der Anmeldung werden nirgends zwischengespeichert und nicht eingebettet", async ({ request }) => {
  const headers = (await request.get("/anmelden")).headers();
  expect(headers["cache-control"]).toContain("no-store");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("same-origin");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Anmelden ist gut lesbar und passt auf schmale Handys: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await enterPassword(page, "niemand@example.test", "falsch");
    await expect(problem(page)).toBeVisible();
    const texts = page.getByRole("main").locator("h1, p, label, input, button");
    expect(await texts.count()).toBeGreaterThan(5);
    for (const text of await texts.all()) {
      const [color, background] = await text.evaluate((element) => {
        let holder: Element = element;
        while (getComputedStyle(holder).backgroundColor === "rgba(0, 0, 0, 0)" && holder.parentElement) holder = holder.parentElement;
        return [getComputedStyle(element).color, getComputedStyle(holder).backgroundColor] as const;
      });
      expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
    }
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
