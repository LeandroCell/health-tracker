import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { type APIRequestContext, type Page, expect } from "@playwright/test";
import { contrast } from "./contrast";

export const packet = JSON.parse(readFileSync("contracts/fixtures/ingest-request.json", "utf8"));
export const send = (request: APIRequestContext, key: string) => request.post("/api/ingest", { data: packet, headers: { authorization: `Bearer ${key}` } });
export const keyField = (page: Page) => page.getByLabel("Dein neuer Schlüssel");
export const problem = (page: Page) => page.getByRole("main").getByRole("alert");
export const setBroken = (request: APIRequestContext, email: string, broken: boolean | "daten" | "entries" | "sleep_segments") => request.post("http://localhost:3211/auth/v1/stoerung", { data: { email, broken } });

/** Meldet an und öffnet das Konto. */
export async function signIn(page: Page, email = `konto-${randomUUID()}@example.test`) {
  await page.goto("/anmelden");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort").fill("richtiges-passwort");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Heute" })).toBeVisible();
  await page.goto("/konto");
  await expect(page.getByRole("heading", { level: 1, name: "Konto" })).toBeVisible();
  return email;
}

export async function createKey(page: Page) {
  await page.getByRole("button", { name: "Schlüssel erstellen" }).click();
  await expect(keyField(page)).toHaveValue(/^ht_[\w-]{43}$/);
  return keyField(page).inputValue();
}

/** Genug Kontrast für jeden Text, und bei doppelter Schrift nichts abgeschnitten. */
export async function expectReadable(page: Page, atLeast: number) {
  const texts = page.getByRole("main").locator("h1, h2, p, label, input:not([type=hidden], [type=range], [type=radio]), button, a, li, li span");
  expect(await texts.count()).toBeGreaterThan(atLeast);
  // Mitten im Übergang ist ein Hintergrund noch halb durchsichtig. Endlose Bewegungen wartet niemand ab.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((animation) => animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime))
    .map((animation) => animation.finished.catch(() => {}))));
  for (const text of await texts.all()) {
    const [color, background] = await text.evaluate((element) => {
      let holder: Element = element;
      while (getComputedStyle(holder).backgroundColor === "rgba(0, 0, 0, 0)" && holder.parentElement) holder = holder.parentElement;
      return [getComputedStyle(element).color, getComputedStyle(holder).backgroundColor] as const;
    });
    expect(contrast(color, background), `${await text.textContent()}: ${color} auf ${background}`).toBeGreaterThanOrEqual(4.5);
  }
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}
