import { expect, test } from "@playwright/test";
import { expectReadable } from "../support/konto";

test("fehlende Werte bleiben leer und werden erklärt, nie als 0", async ({ page }) => {
  await page.goto("/bausteine");
  const missing = page.getByRole("group", { name: "HRV" });
  await expect(missing).toContainText("Kein Wert");
  await expect(page.getByRole("group", { name: "Blutsauerstoff" })).toContainText("Liefert Garmin nicht.");
  for (const name of ["HRV", "Blutsauerstoff"]) await expect(page.getByRole("group", { name })).not.toContainText(/\d/);
});

test("die Bewertung steht als Wort da, nicht nur als Farbe", async ({ page }) => {
  await page.goto("/bausteine");
  for (const word of ["Gut", "Normal", "Niedrig"]) await expect(page.getByRole("region", { name: "Bewertung" }).getByText(word, { exact: true })).toBeVisible();
});

test("Blatt öffnen, schließen und dort weitermachen, wo man war", async ({ page }) => {
  await page.goto("/bausteine");
  const open = page.getByRole("button", { name: "Blatt öffnen" });
  const sheet = page.getByRole("dialog", { name: "Beispiel" });
  for (const close of [() => page.keyboard.press("Escape"), () => sheet.getByRole("button", { name: "Schließen" }).click(), () => page.mouse.click(5, 5)]) {
    await open.click();
    await expect(sheet).toBeVisible();
    await close();
    await expect(sheet).toBeHidden();
    await expect(open).toBeFocused();
  }
});

test("Schalter lässt sich antippen und per Tastatur bedienen", async ({ page }) => {
  await page.goto("/bausteine");
  const control = page.getByRole("switch", { name: "Erinnerung am Abend" });
  await expect(control).not.toBeChecked();
  await page.getByText("Erinnerung am Abend").click();
  await expect(control).toBeChecked();
  await control.press("Space");
  await expect(control).not.toBeChecked();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Bausteine sind gut lesbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/bausteine");
    await expectReadable(page, 20);
  });
}
