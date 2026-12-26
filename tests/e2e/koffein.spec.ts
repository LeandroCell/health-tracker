import { type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, setBroken, signIn } from "../support/konto";

const course = (page: Page) => page.getByRole("region", { name: "Koffein im Körper" });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function drink(page: Page, mg: string) {
  await page.goto("/tagebuch");
  await page.getByLabel("Koffein in mg").fill(mg);
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
}

/** Erfundene Nächte, jede beginnt um 22:30 Uhr in UTC. */
async function sendNights(page: Page, count: number) {
  const key = await createKey(page);
  const yesterday = shiftDay(localDay(new Date(), "Europe/Berlin"), -1);
  const sleepSegments = Array.from({ length: count }, (_, ago) => {
    const day = shiftDay(yesterday, -ago - 1);
    return { phase: "core", start: `${day}T22:30:00.000Z`, end: `${shiftDay(day, 1)}T05:00:00.000Z` };
  });
  const answer = await page.request.post("/api/ingest", { data: { ...packet, dailyMetrics: [], sleepSegments }, headers: { authorization: `Bearer ${key}` } });
  expect(answer.status()).toBe(200);
}

test("nach dem Speichern steht da, wie viel Koffein geschätzt noch da ist", async ({ page }) => {
  await signIn(page);
  await page.goto("/tagebuch");
  await expect(page.getByRole("heading", { level: 1, name: "Tagebuch" })).toBeVisible();
  await expect(course(page)).toHaveCount(0);
  await drink(page, "160");
  await expect(course(page).getByText("etwa 160 mg")).toBeVisible();
  await expect(course(page).getByText("Um Mitternacht", { exact: true })).toBeVisible();
  await expect(course(page)).toContainText("Sobald 14 Nächte mit Schlafphasen da sind");
  await drink(page, "80");
  await expect(course(page).getByText("etwa 240 mg")).toBeVisible();
});

test("0 mg ergibt keinen Verlauf", async ({ page }) => {
  await signIn(page);
  await drink(page, "0");
  await expect(course(page)).toHaveCount(0);
});

test("mit genug Nächten reicht die Kurve bis zur üblichen Schlafenszeit", async ({ page }) => {
  await signIn(page);
  await sendNights(page, 20);
  await drink(page, "200");
  await expect(course(page).getByText(/^Zur üblichen Schlafenszeit, gegen \d{1,2}:\d\d Uhr$/)).toBeVisible();
  await expect(course(page)).not.toContainText("Sobald 14 Nächte");
});

test("ist der Schlaf nicht lesbar, bleibt das Tagebuch benutzbar", async ({ page, request }) => {
  const email = await signIn(page);
  await setBroken(request, email, "sleep_segments");
  await drink(page, "160");
  await expect(course(page).getByText("Um Mitternacht", { exact: true })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar, auch schmal mit doppelter Schrift: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await signIn(page);
    await sendNights(page, 14);
    await drink(page, "200");
    await expect(course(page)).toBeVisible();
    await expectReadable(page, 20);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}
