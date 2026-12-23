import { type Locator, type Page, expect, test } from "@playwright/test";
import { inventedDays } from "../../diagramme/erfunden";
import { contrast } from "../support/contrast";

const chart = (page: Page, name: string) => page.getByRole("region", { name });
const readout = (page: Page, name: string) => chart(page, name).getByTestId("anzeige");
const slider = (page: Page, name: string) => chart(page, name).getByRole("slider");
const plot = (page: Page, name: string) => chart(page, name).getByTestId("flaeche");
const steps = new Map(inventedDays("steps", "2026-12-01").map(({ day, value }) => [day, `${value.toLocaleString("de-DE")} Schritte`]));
const week = "/diagramme?ansicht=woche&tag=2026-01-14"; // 12. bis 18. Januar
const days = ["2026-01-12", "2026-01-13", "2026-01-14", "2026-01-15", "2026-01-16", "2026-01-17", "2026-01-18"];

/** Tippt oder klickt in die Mitte des Platzes, wie man es auf dem Gerät täte. */
async function choose(target: Locator, index: number, count: number, touch: boolean) {
  const { width, height } = (await target.boundingBox())!;
  const position = { x: ((index + 0.5) / count) * width, y: height / 2 };
  await (touch ? target.tap({ position }) : target.click({ position }));
}

test("ohne Angabe erscheint die aktuelle Woche, und in die Zukunft geht es nicht", async ({ page }) => {
  await page.goto("/diagramme");
  await expect(page.getByRole("link", { name: "Woche", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("link", { name: "Vorige Woche" })).not.toHaveAttribute("aria-disabled");
  const title = page.getByTestId("zeitraum");
  const current = (await title.textContent())!;
  await page.getByRole("link", { name: "Vorige Woche" }).click();
  await expect(title).not.toHaveText(current);
  const next = page.getByRole("link", { name: "Nächste Woche" });
  await expect(next).not.toHaveAttribute("aria-disabled");
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(title).toHaveText(current);
  await expect(next).toHaveAttribute("aria-disabled", "true");
  // Wer mit der Tastatur blättert, verliert am Ende nicht die Stelle.
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title).toHaveText(current);
});

test("alle vier Ansichten, vor, zurück und die Zurück-Taste", async ({ page }) => {
  await page.goto(week);
  const title = page.getByTestId("zeitraum");
  await expect(title).toHaveText(/^12\.\s?–\s?18\. Januar 2026$/);
  await page.getByRole("link", { name: "Vorige Woche" }).click();
  await expect(title).toHaveText(/^5\.\s?–\s?11\. Januar 2026$/);
  await page.getByRole("link", { name: "Nächste Woche" }).click();
  await expect(title).toHaveText(/^12\./);
  await page.getByRole("link", { name: "Monat", exact: true }).click();
  await expect(title).toHaveText("Januar 2026");
  await expect(slider(page, "Schritte")).toHaveAttribute("max", "30");
  await page.getByRole("link", { name: "Jahr", exact: true }).click();
  await expect(title).toHaveText("2026");
  await expect(slider(page, "Schritte")).toHaveAttribute("max", "11");
  await page.getByRole("link", { name: "Tag", exact: true }).click();
  await expect(title).toHaveText("Montag, 12. Januar 2026");
  await page.goBack();
  await expect(title).toHaveText("2026");
});

test("Antippen zeigt den Wert, und eine Lücke bleibt eine Lücke", async ({ page, hasTouch }) => {
  // Ein Zeitraum mit mindestens einer Lücke, damit der Test nicht ins Leere läuft.
  const gap = days.findIndex((day) => !steps.has(day));
  const full = days.findIndex((day) => steps.has(day));
  expect(gap).toBeGreaterThanOrEqual(0);
  await page.goto(week);
  await expect(readout(page, "Schritte")).toContainText(`Schnitt aus ${days.filter((day) => steps.has(day)).length} Tagen`);
  await choose(plot(page, "Schritte"), full, 7, hasTouch);
  await expect(readout(page, "Schritte")).toContainText(steps.get(days[full]!)!);
  await choose(plot(page, "Schritte"), gap, 7, hasTouch);
  await expect(readout(page, "Schritte")).toContainText("Kein Wert");
  // Die anderen Diagramme bleiben, wie sie sind.
  await expect(readout(page, "Gewicht")).toContainText("Schnitt aus");
});

test("noch einmal antippen oder mit der Maus weggehen zeigt wieder den Schnitt", async ({ page, hasTouch }) => {
  await page.goto(week);
  await choose(plot(page, "Schritte"), 1, 7, hasTouch);
  await expect(readout(page, "Schritte")).toContainText("Dienstag, 13. Januar");
  if (hasTouch) await choose(plot(page, "Schritte"), 1, 7, true);
  else await page.mouse.move(0, 0);
  await expect(readout(page, "Schritte")).toContainText("Schnitt aus");
});

test("Scrollen über das Diagramm ändert die Auswahl nicht", async ({ page }) => {
  await page.goto(week);
  const area = plot(page, "Schritte");
  const { x, y, width } = (await area.boundingBox())!;
  const at = (slot: number) => ({ pointerType: "touch", bubbles: true, buttons: 1, clientX: x + ((slot + 0.5) / 7) * width, clientY: y + 20 });
  // So meldet der Browser einen Finger, der schräg beginnt und dann die Seite scrollt.
  const scroll = async () => {
    await area.dispatchEvent("pointerdown", at(0));
    await area.dispatchEvent("pointermove", at(1));
    await area.dispatchEvent("pointercancel", at(1));
  };
  await scroll();
  await expect(readout(page, "Schritte")).toContainText("Schnitt aus");
  await area.dispatchEvent("pointerdown", at(4));
  await area.dispatchEvent("pointerup", at(4));
  await expect(readout(page, "Schritte")).toContainText("Freitag, 16. Januar");
  await scroll();
  await expect(readout(page, "Schritte")).toContainText("Freitag, 16. Januar");
});

test("waagrecht ziehen wandert mit", async ({ page }) => {
  await page.goto(week);
  const area = plot(page, "Schritte");
  const { x, y, width } = (await area.boundingBox())!;
  const at = (slot: number) => ({ pointerType: "touch", bubbles: true, buttons: 1, clientX: x + ((slot + 0.5) / 7) * width, clientY: y + 20 });
  await area.dispatchEvent("pointerdown", at(0));
  for (const slot of [1, 2, 3]) await area.dispatchEvent("pointermove", at(slot));
  await area.dispatchEvent("pointerup", at(3));
  await expect(readout(page, "Schritte")).toContainText("Donnerstag, 15. Januar");
});

for (const key of ["ArrowLeft", "ArrowRight", "End", "PageUp", "PageDown"]) {
  test(`die erste Taste zeigt den neuesten Wert: ${key}`, async ({ page }) => {
    await page.goto(week);
    await slider(page, "Schritte").focus();
    await page.keyboard.press(key);
    await expect(readout(page, "Schritte")).toContainText("Sonntag, 18. Januar");
    await page.keyboard.press("ArrowLeft");
    await expect(readout(page, "Schritte")).toContainText("Samstag, 17. Januar");
  });
}

test("Vorlesehilfen gehen in Schritten von einem Tag", async ({ page }) => {
  await page.goto("/diagramme?ansicht=monat&tag=2026-01-14");
  await expect(slider(page, "Schritte")).toHaveAttribute("step", "1");
});

test("Pfeiltasten wählen jeden Tag, und Vorlesehilfen hören dasselbe", async ({ page }) => {
  await page.goto(week);
  const control = slider(page, "Schritte");
  await control.focus();
  await page.keyboard.press("Home");
  for (const day of days) {
    const text = steps.get(day) ?? "Kein Wert";
    await expect(readout(page, "Schritte")).toContainText(text);
    await expect(control).toHaveAttribute("aria-valuetext", new RegExp(`${Number(day.slice(-2))}\\. Januar: ${text.replace(".", "\\.")}$`));
    await page.keyboard.press("ArrowRight");
  }
  await page.keyboard.press("Escape");
  await expect(readout(page, "Schritte")).toContainText("Schnitt aus");
});

test("die Tabelle enthält jeden Tag mit demselben Wert", async ({ page }) => {
  await page.goto(week);
  await chart(page, "Schritte").getByText("Als Tabelle").click();
  const rows = chart(page, "Schritte").getByRole("row");
  await expect(rows).toHaveCount(8);
  for (const [index, day] of days.entries()) await expect(rows.nth(index + 1).getByRole("cell")).toHaveText(steps.get(day) ?? "Kein Wert");
});

test("die Linie hat Unterbrechungen, wo Werte fehlen", async ({ page }) => {
  await page.goto("/diagramme?ansicht=monat&tag=2026-01-14");
  const present = new Set(inventedDays("resting_hr", "2026-01-31").map(({ day }) => day));
  let pieces = 0;
  for (let day = 1; day <= 31; day++) {
    const has = (number: number) => present.has(`2026-01-${String(number).padStart(2, "0")}`);
    if (has(day) && has(day + 1) && !has(day - 1)) pieces++;
  }
  expect(pieces).toBeGreaterThan(1);
  await expect(plot(page, "Ruhepuls").locator("path")).toHaveCount(pieces);
});

test("Tag: Puls je Stunde mit Spanne, sonst der Tageswert als Zahl", async ({ page }) => {
  await page.goto("/diagramme?ansicht=tag&tag=2026-01-13");
  await expect(chart(page, "Puls")).toBeVisible();
  await expect(slider(page, "Puls")).toHaveAttribute("max", "23");
  await chart(page, "Puls").getByText("Als Tabelle").click();
  await expect(chart(page, "Puls").getByRole("cell").filter({ hasText: / bis / }).first()).toBeVisible();
  await expect(chart(page, "Schritte")).toContainText(steps.get("2026-01-13")!);
  await expect(slider(page, "Schritte")).toHaveCount(0);
});

for (const [day, hours] of [["2026-03-29", 23], ["2026-10-25", 25]] as const) {
  test(`Zeitumstellung am ${day}: ${hours} Stunden`, async ({ page }) => {
    await page.goto(`/diagramme?ansicht=tag&tag=${day}`);
    await expect(slider(page, "Puls")).toHaveAttribute("max", String(hours - 1));
  });
}

test("ganz ohne Werte und mit einem einzigen", async ({ page }) => {
  for (const view of ["tag", "woche", "monat", "jahr"]) {
    await page.goto(`/diagramme?ansicht=${view}&tag=2020-01-06`);
    await expect(chart(page, "Schritte")).toContainText("Keine Werte in diesem Zeitraum");
    await expect(slider(page, "Schritte")).toHaveCount(0);
  }
  await page.goto("/diagramme?ansicht=woche&tag=2024-06-01");
  await expect(readout(page, "Gewicht")).toContainText("Schnitt aus 1 Tag");
  await expect(plot(page, "Gewicht").getByTestId("punkt")).toHaveCount(1);
});

test("was Garmin nicht liefert, wird so benannt statt leer gezeigt", async ({ page }) => {
  await page.goto(week);
  await expect(chart(page, "Blutsauerstoff")).toContainText("Liefert Garmin nicht.");
  await expect(chart(page, "Blutsauerstoff")).not.toContainText("Keine Werte");
});

test("ohne Internet bleibt das geladene Diagramm bedienbar", async ({ page, context, hasTouch }) => {
  await page.goto(week, { waitUntil: "networkidle" });
  await context.setOffline(true);
  await choose(plot(page, "Schritte"), 1, 7, hasTouch);
  await expect(readout(page, "Schritte")).toContainText("Dienstag, 13. Januar");
});

test("lädt ohne Fehler in der Konsole", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  for (const view of ["tag", "woche", "monat", "jahr"]) await page.goto(`/diagramme?ansicht=${view}&tag=2026-01-13`, { waitUntil: "networkidle" });
  expect(errors).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar und erkennbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(week);
    await chart(page, "Schritte").getByText("Als Tabelle").click();
    const colors = await page.getByRole("main").evaluate((main) => {
      const behind = (element: Element | null): string => {
        while (element && getComputedStyle(element).backgroundColor === "rgba(0, 0, 0, 0)") element = element.parentElement;
        return getComputedStyle(element ?? document.body).backgroundColor;
      };
      const texts = [...main.querySelectorAll("*")].filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()));
      return {
        texts: texts.map((element) => [getComputedStyle(element).color, behind(element), element.textContent!] as const),
        marks: [...main.querySelectorAll("[data-testid=saeule], [data-testid=punkt]")].map((element) => [getComputedStyle(element).backgroundColor, behind(element.parentElement)] as const),
      };
    });
    expect(colors.texts.length).toBeGreaterThan(40);
    expect(colors.marks.length).toBeGreaterThan(10);
    for (const [color, background, text] of colors.texts) expect(contrast(color, background), text).toBeGreaterThanOrEqual(4.5);
    for (const [color, background] of colors.marks) expect(contrast(color, background)).toBeGreaterThanOrEqual(3);

    await page.goto("/diagramme?ansicht=tag&tag=2026-01-13");
    const ranges = await page.getByTestId("spanne").evaluateAll((elements) => elements.map((element) => [getComputedStyle(element).borderTopColor, getComputedStyle(element.closest("section")!).backgroundColor] as const));
    expect(ranges.length).toBeGreaterThan(10);
    for (const [color, background] of ranges) expect(contrast(color, background)).toBeGreaterThanOrEqual(3);
  });
}

for (const [view, day] of [["tag", "2026-01-13"], ["woche", "2026-01-13"], ["monat", "2026-01-13"], ["monat", "2026-02-10"], ["jahr", "2026-01-13"]]) {
  test(`schmales Handy mit doppelter Schrift: ${view} ${day}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`/diagramme?ansicht=${view}&tag=${day}`);
    // Eine breite Schrift: Welche ein Gerät mitbringt, wissen wir nicht.
    await page.addStyleTag({ content: "html { font-size: 200% !important; } body { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" });
    for (const summary of await page.getByText("Als Tabelle").all()) await summary.click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // Zwischen den Beschriftungen einer Achse bleibt sichtbar Abstand, und es sind immer mindestens zwei.
    const crowded = await page.getByRole("main").evaluate((main) => [...main.querySelectorAll("[data-testid=zeitachse]")].flatMap((axis) => {
      const boxes = [...axis.children].map((child) => child.getBoundingClientRect()).filter(({ width }) => width > 0);
      return boxes.length < 2 ? ["zu wenige"] : boxes.slice(1).filter((box, index) => box.left < boxes[index]!.right + 4).map(() => "zu eng");
    }).length);
    expect(crowded).toBe(0);
  });
}

for (const [width, size] of [[320, 100], [375, 100], [393, 100], [393, 125], [393, 200], [320, 200]] as const) {
  test(`beim Auswählen springt nichts: ${width} Pixel, Schrift ${size} %`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const [view, name] of [["tag", "Puls"], ["woche", "Schritte"], ["woche", "Schlafdauer"], ["monat", "Ruhepuls"], ["jahr", "Schritte"], ["jahr", "Schlafdauer"]] as const) {
      await page.goto(`/diagramme?ansicht=${view}&tag=2026-01-13`);
      await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
      const top = () => plot(page, name).evaluate((area) => area.getBoundingClientRect().top - area.closest("section")!.getBoundingClientRect().top);
      const before = await top();
      await slider(page, name).focus();
      await page.keyboard.press("Home");
      const count = Number(await slider(page, name).getAttribute("max")) + 1;
      const seen = [];
      for (let index = 0; index < count; index++) {
        seen.push(Math.round(Math.abs((await top()) - before)));
        await page.keyboard.press("ArrowRight");
      }
      expect(Math.max(...seen), `${view} ${name}`).toBeLessThanOrEqual(1);
    }
  });
}
