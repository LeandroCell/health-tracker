import { type Page, expect, test } from "@playwright/test";
import { exportZip, phone, record, xml } from "../support/export";
import { expectReadable, signIn } from "../support/konto";

const DAY = 86_400_000;
const dayAt = (index: number) => new Date(Date.UTC(2024, 0, 1) + index * DAY).toISOString().slice(0, 10);

/** Erfundene Werte: vier Messwerte für jeden Tag ab dem 1. Januar 2024. */
const days = (count: number) => Array.from({ length: count }, (_, index) => {
  const day = dayAt(index);
  return [
    record("steps", `${day} 12:00:00 +0100`, `${day} 12:30:00 +0100`, 8000 + index),
    record("pulse", `${day} 00:00:00 +0100`, `${day} 22:00:00 +0100`, 52),
    record("hrv", `${day} 03:00:00 +0100`, `${day} 03:01:00 +0100`, 48),
    record("sleep", `${day} 00:00:00 +0100`, `${day} 07:30:00 +0100`, "AsleepCore"),
  ];
}).flat();
const EXPORTED = "2026-12-01 09:00:00 +0100";
const zipFile = (records: string[]) => ({ name: "Export.zip", mimeType: "application/zip", buffer: exportZip(records, EXPORTED) });

const picker = (page: Page) => page.getByLabel("Export aus Apple Health");
const upload = (page: Page) => page.getByRole("button", { name: "In die App laden" });
const resume = (page: Page) => page.getByRole("button", { name: "Weiter laden" });
const problem = (page: Page) => page.getByRole("main").getByRole("alert");
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });

async function open(page: Page) {
  const email = await signIn(page);
  await page.goto("/trends");
  await page.getByRole("main").getByRole("link", { name: "Archiv" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Archiv" })).toBeVisible();
  return email;
}
const segments = async (page: Page) => (await (await page.request.get("/konto/export")).json()).daten.sleep_segments as object[];
const stored = async (page: Page) => (await (await page.request.get("/konto/export")).json()).daten.daily_metrics as { day: string; metric: string; value: number }[];

test("ohne Anmeldung geht es zum Anmelden, und nichts lässt sich speichern", async ({ request }) => {
  expect((await request.get("/trends/archiv")).url()).toMatch(/\/anmelden$/);
  expect((await request.post("/api/import", { data: { person: "x", values: [] } })).status()).toBe(401);
});

test("wählen, prüfen, laden: Erst der Knopf schickt etwas ab", async ({ page }) => {
  const email = await open(page);
  const sent: string[] = [];
  page.on("request", (request) => request.method() === "POST" && sent.push(request.url()));
  await picker(page).setInputFiles(zipFile([...days(10), record("steps", "2024-01-03 18:00:00 +0100", "2024-01-03 18:10:00 +0100", 500, { name: "Lauf-App", device: "none" }), record("steps", "2024-01-04 18:00:00 +0100", "2024-01-04 18:10:00 +0100", 500, phone)]));
  await expect(heading(page, "10 Tage gefunden")).toBeVisible();
  await expect(page.getByText("1. Januar 2024 bis 10. Januar 2024")).toBeVisible();
  await expect(page.getByText("Lauf-App")).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByRole("list", { name: "Zum Vergleichen" }).getByRole("listitem")).toHaveCount(5);
  await expect(page.getByRole("list", { name: "Zum Vergleichen" }).getByRole("listitem").first()).toContainText("7:30");
  expect(sent).toEqual([]);

  await upload(page).click();
  await expect(heading(page, "Alles da")).toBeVisible();
  await expect(page.getByText("50 Werte sind in deinem Konto, darunter 10 Nächte.")).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(await segments(page)).toHaveLength(10);
  const values = await stored(page);
  expect(values).toHaveLength(40);
  expect(values).toContainEqual(expect.objectContaining({ day: "2024-01-04", metric: "steps", value: 8503 }));
  await expect(page.getByRole("link", { name: "Zu Heute" })).toBeVisible();
  await page.getByRole("link", { name: "Nächte ansehen" }).click();
  await expect(page.getByRole("region", { name: "Nächte im Überblick" })).toContainText("10 Nächte");
});

test("Internet weg mitten im Laden: danach geht es an derselben Stelle weiter", async ({ page }) => {
  await open(page);
  let calls = 0;
  await page.route("**/api/import", (route) => (++calls === 2 ? route.abort("internetdisconnected") : route.continue()));
  await picker(page).setInputFiles(zipFile(days(600)));
  await upload(page).click();
  await expect(problem(page)).toContainText("Keine Verbindung");
  await expect(problem(page)).toBeInViewport({ ratio: 1 });
  await expect(resume(page)).toBeInViewport();
  expect(await stored(page)).toHaveLength(2000);
  await resume(page).click();
  await expect(heading(page, "Alles da")).toBeVisible();
  await expect(page.getByText("3.000 Werte")).toBeVisible();
  expect(calls).toBe(4);
  expect(await segments(page)).toHaveLength(600);
  expect(await stored(page)).toHaveLength(2400);
});

test("Abbrechen hält an, und zweimal laden ergibt dasselbe", async ({ page }) => {
  await open(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let calls = 0;
  await page.route("**/api/import", async (route) => {
    if (++calls === 1) await held;
    await route.continue().catch(() => {});
  });
  await picker(page).setInputFiles(zipFile(days(3)));
  await upload(page).click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(upload(page)).toBeVisible();
  await expect(problem(page)).toHaveCount(0);
  release();
  for (let round = 0; round < 2; round++) {
    await upload(page).click();
    await expect(heading(page, "Alles da")).toBeVisible();
    expect(await stored(page)).toHaveLength(12);
    expect(await segments(page)).toHaveLength(3);
    await expect(page.getByText("3 Nächte waren schon da und bleiben unverändert.")).toHaveCount(round);
    await page.getByRole("button", { name: "Noch eine Datei" }).click();
    await picker(page).setInputFiles(zipFile(days(3)));
  }
});

test("eine falsche Datei wird erklärt, danach geht die richtige", async ({ page }) => {
  await open(page);
  await picker(page).setInputFiles({ name: "Urlaub.zip", mimeType: "application/zip", buffer: Buffer.from("kein Export") });
  await expect(problem(page)).toContainText("kein Export aus Apple Health");
  await picker(page).setInputFiles({ name: "Export.xml", mimeType: "text/xml", buffer: Buffer.from(xml(days(1), EXPORTED)) });
  await expect(heading(page, "1 Tag gefunden")).toBeVisible();
  await page.getByRole("button", { name: "Andere Datei" }).click();
  await expect(picker(page)).toBeAttached();
  await expect(problem(page)).toHaveCount(0);
});

test("die Datei lässt sich auch auf die Seite ziehen", async ({ page }) => {
  await open(page);
  const data = await page.evaluateHandle((text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], "Export.xml"));
    return transfer;
  }, xml(days(2), EXPORTED));
  await page.dispatchEvent("main", "drop", { dataTransfer: data });
  await expect(heading(page, "2 Tage gefunden")).toBeVisible();
});

test("wechselt das Konto oder endet die Anmeldung, landet nichts im falschen Konto", async ({ page, context }) => {
  await open(page);
  await picker(page).setInputFiles(zipFile(days(2)));
  await expect(upload(page)).toBeVisible();
  await context.clearCookies();
  await upload(page).click();
  await expect(problem(page)).toContainText("nicht mehr angemeldet");
  const second = await context.newPage();
  await signIn(second);
  await upload(page).click();
  await expect(problem(page)).toContainText("anderes Konto");
  expect(await stored(second)).toEqual([]);
});

test("zu viele Anfragen und Störungen werden erklärt", async ({ page }) => {
  await open(page);
  await picker(page).setInputFiles(zipFile(days(1)));
  for (const [status, text] of [[429, "zehn Minuten"], [500, "nicht geklappt"]] as const) {
    await page.route("**/api/import", (route) => route.fulfill({ status, body: "" }), { times: 1 });
    await upload(page).click();
    await expect(problem(page)).toContainText(text);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar und mit größter Schrift nichts abgeschnitten: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page);
    await expectReadable(page, 4);
    await picker(page).setInputFiles(zipFile([...days(8), record("steps", "2024-01-03 18:00:00 +0100", "2024-01-03 18:10:00 +0100", 500, { name: "Lauf-App", device: "none" })]));
    await expect(upload(page)).toBeVisible();
    await expectReadable(page, 10);
    await upload(page).click();
    await expect(heading(page, "Alles da")).toBeVisible();
    await expectReadable(page, 2);
  });
}

test("nach jedem Schritt liegt der Fokus auf dem neuen Inhalt", async ({ page }) => {
  await open(page);
  await picker(page).setInputFiles(zipFile(days(1)));
  await expect(page.getByRole("group", { name: "1 Tag gefunden" })).toBeFocused();
  expect(await page.getByRole("group", { name: "1 Tag gefunden" }).evaluate((group) => getComputedStyle(group).outlineStyle)).toBe("none");
  await upload(page).click();
  await expect(page.getByRole("group", { name: "Alles da" })).toBeFocused();
});

test("ohne Schlaf in der Datei geht es ohne Nordlicht weiter", async ({ page }) => {
  await open(page);
  await picker(page).setInputFiles(zipFile([record("steps", "2024-01-03 18:00:00 +0100", "2024-01-03 18:10:00 +0100", 500)]));
  await expect(heading(page, "1 Tag gefunden")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await upload(page).click();
  await expect(page.getByText("1 Wert ist in deinem Konto.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Nächte ansehen" })).toHaveCount(0);
});
