import { type APIRequestContext, type Locator, type Page, expect, test } from "@playwright/test";
import { expectReadable, problem, signIn } from "../support/konto";

const PATH = "/eintragen/training";
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const canvas = (page: Page) => page.getByRole("main").locator("canvas");
const picture = (page: Page) => page.locator("main canvas").screenshot();
const API = "http://localhost:3211";

/** Legt mit der Anmeldung der Person Gewicht, Profil und Gewohnheit an und liest die Haken. Alles erfunden. */
async function data(request: APIRequestContext, email: string) {
  const session = await (await request.post(`${API}/auth/v1/token?grant_type=password`, { headers: { apikey: "sb_publishable_test" }, data: { email, password: "richtiges-passwort" } })).json();
  const headers = { apikey: "sb_publishable_test", authorization: `Bearer ${session.access_token}` };
  const post = async (path: string, body: object) => {
    const answer = await request.post(`${API}/rest/v1/${path}`, { headers, data: body });
    expect(answer.ok(), await answer.text()).toBe(true);
    return answer;
  };
  return {
    body: async () => { await post("weight_profile", { height: 180, age: 30, goal: 78, goal_is_normal: false }); await post("weight_entries", { day: "2026-01-10", weight: 80 }); },
    habit: (name: string, symbol: string) => post("habits", { id: crypto.randomUUID(), name, symbol, weekly_goal: 4 }),
    train: (row: object) => post("workouts", { time_zone: "Europe/Berlin", seconds: 3600, program: "gym", goal: "build", kcal: 310, ...row }),
    workouts: async () => (await (await request.get(`${API}/rest/v1/workouts?select=name,program,seconds,kcal,sets&order=started_at`, { headers })).json()) as { name: string; program: string; seconds: number; kcal: number | null; sets: { exercise: string; set: number; reps?: number; weight?: number; seconds?: number }[] }[],
    checks: async () => Object.fromEntries((await (await post("rpc/my_habits", {})).json() as { name: string; days: string[] }[]).map(({ name, days }) => [name, days.length])),
  };
}
/** Öffnet „Anpassen“, ändert etwas und schließt wieder. */
async function setup(page: Page, change: (sheet: Locator) => Promise<unknown>) {
  await button(page, "Anpassen").click();
  const sheet = page.getByRole("dialog", { name: "Dein Training" });
  await change(sheet);
  await sheet.getByRole("button", { name: "Schließen" }).click();
}
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** Geht das ganze Training im Zeitraffer durch, 20 Sekunden je Satz und Pause. */
async function train(page: Page) {
  const done = page.getByRole("link", { name: "Fertig", exact: true });
  const next = page.getByRole("button", { name: /^(Satz geschafft|Früher fertig|Pause beenden)$/ });
  for (;;) {
    await next.or(done).waitFor();
    if (await done.isVisible()) return;
    await page.clock.fastForward(20_000);
    // Läuft die Uhr dabei von selbst weiter, wechselt der Knopf. Dann zählt die nächste Runde.
    await next.click({ timeout: 1000 }).catch(() => {});
  }
}

/** Ohne Tag erscheint das nächste Training der Woche. Die Tests nennen deshalb einen. */
const MONDAY = `${PATH}?plan=gym&tag=1`;
async function open(page: Page, path = MONDAY) {
  await signIn(page);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test("beide Programme mit allen Tagen, und der Tag bleibt beim Zurückgehen", async ({ page }) => {
  await signIn(page);
  await page.goto("/eintragen");
  await page.getByRole("link", { name: "Training" }).click();
  await page.getByRole("radio", { name: "Montag, Oberkörper A" }).check();
  await expect(heading(page, "Oberkörper A")).toBeVisible();
  await expect(page.getByRole("link", { name: /Bankdrücken/ })).toContainText("4 × 6–8, Pause 2:30");

  await page.getByRole("radio", { name: "Zuhause" }).check();
  await expect(heading(page, "Drücken und Bauch")).toBeVisible();
  await page.getByRole("radio", { name: "Donnerstag, Rücken und Arme" }).check();
  await expect(heading(page, "Rücken und Arme")).toBeVisible();
  await page.reload();
  await expect(heading(page, "Rücken und Arme")).toBeVisible();

  await page.getByRole("link", { name: /Superman mit Zug/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Superman mit Zug" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Nur dein Körper");
  await page.getByRole("link", { name: "Zurück zu Training" }).click();
  await expect(heading(page, "Rücken und Arme")).toBeVisible();
});

test("die Tage lassen sich mit der Tastatur wechseln", async ({ page }) => {
  await open(page);
  await page.getByRole("radio", { name: "Montag, Oberkörper A" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(heading(page, "Unterkörper A")).toBeVisible();
});

test("eine unsinnige Adresse zeigt den ersten Tag, eine unbekannte Übung gibt es nicht", async ({ page }) => {
  await open(page, `${PATH}?plan=mond&tag=9`);
  await expect(heading(page, "Oberkörper A")).toBeVisible();
  expect((await page.goto(`${PATH}/uebungen/gibt-es-nicht`))!.status()).toBe(404);
  await page.goto(`${PATH}/uebungen/liegestuetze?von=quatsch`);
  await expect(page.getByRole("link", { name: "Zurück zu Training" })).toHaveAttribute("href", `${PATH}?plan=gym&tag=1`);
});

test("Übungen finden: Muskel am Körper, Knopf, Suche und ohne Geräte", async ({ page }) => {
  await open(page, `${PATH}/uebungen`);
  const list = page.getByRole("list", { name: "Übungen" });
  const box = (await page.locator("[data-pick]").boundingBox())!;
  // Die Brust der linken Figur, etwas neben der Mitte.
  const unit = box.height / 8.35;
  const apart = Math.min(box.width / 4, 2.15 * unit);
  await page.mouse.click(box.x + box.width / 2 - apart + 0.5 * unit, box.y + box.height - (5.8 + 0.12) * unit);
  await expect(page.getByRole("checkbox", { name: "Brust" })).toBeChecked();
  await expect(list.getByRole("link", { name: "Bankdrücken", exact: true })).toBeVisible();
  await expect(list.getByRole("link", { name: "Kniebeuge", exact: true })).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Ohne Geräte" }).check();
  await expect(list.getByRole("link", { name: "Bankdrücken", exact: true })).toHaveCount(0);
  await expect(list.getByRole("link", { name: "Liegestütze", exact: true })).toBeVisible();

  await page.getByRole("searchbox", { name: "Übung suchen" }).fill("gibt es nicht");
  await expect(page.getByRole("status").filter({ hasText: "0 Übungen" })).toBeVisible();
  await page.getByRole("button", { name: "Filter zurücksetzen" }).click();
  await expect(page.getByRole("checkbox", { name: "Brust" })).not.toBeChecked();
  await page.getByRole("searchbox", { name: "Übung suchen" }).fill("KNIEBEUGE ohne");
  await expect(list.getByRole("listitem")).toHaveCount(1);
});

test("die Glut wandert mit dem Tag und steht danach still", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "WebKit zeichnet im Test nicht mit der Grafikkarte");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect(canvas(page)).toHaveAttribute("data-drawn", "");
  const first = await picture(page);
  await page.waitForTimeout(300);
  expect((await picture(page)).equals(first)).toBe(true);
  await page.getByRole("radio", { name: "Dienstag, Unterkörper A" }).check();
  await expect.poll(async () => (await picture(page)).equals(first)).toBe(false);
});

test("ohne Grafikkarte erscheint die einfache Figur", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await open(page);
  await expect(canvas(page)).not.toHaveAttribute("data-drawn");
  await expect(page.locator("main svg[viewBox] line[data-hot]").first()).toBeVisible();
});

test("das Ziel ändert den Plan und bleibt gemerkt", async ({ page }) => {
  await open(page);
  const press = page.getByRole("link", { name: /Bankdrücken/ });
  await expect(press).toContainText("4 × 6–8, Pause 2:30");
  await expect(heading(page, "Ausdauer")).toHaveCount(0);
  await setup(page, async (sheet) => sheet.getByRole("radio", { name: "Abnehmen" }).check());
  await expect(press).toContainText("4 × 10–12, Pause 1:30");
  await expect(heading(page, "Ausdauer")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("main")).toContainText("Abnehmen");
  await expect(press).toContainText("4 × 10–12, Pause 1:30");
});

test("Übungen werden vorgemacht: im Video mit Quelle, sonst von der Figur, und lassen sich anhalten", async ({ page }) => {
  await open(page, `${PATH}/uebungen/bankdruecken`);
  const video = page.locator("main video");
  await expect(video).toHaveAttribute("src", "/uebungen/bankdruecken.mp4");
  expect((await page.request.get("/uebungen/bankdruecken.mp4")).headers()["content-type"]).toBe("video/mp4");
  await expect(page.getByRole("main")).toContainText("CC BY-SA 4.0");
  await button(page, "Vormachen anhalten").click();
  await expect(button(page, "Vormachen abspielen")).toBeVisible();
  expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);

  await page.goto(`${PATH}/uebungen/liegestuetze`);
  const figure = page.getByRole("img", { name: "Liegestütze, vorgemacht von einer Figur" });
  const frame = () => figure.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  await expect.poll(() => figure.evaluate((element: HTMLCanvasElement) => element.getContext("2d")!.getImageData(0, 0, element.width, element.height).data.some((value) => value > 200))).toBe(true);
  const first = await frame();
  await expect.poll(async () => await frame() === first).toBe(false);
  await button(page, "Vormachen anhalten").click();
  const still = await frame();
  await page.waitForTimeout(300);
  expect(await frame() === still).toBe(true);
});

test("mit „Bewegung reduzieren“ läuft nichts von selbst", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, `${PATH}/uebungen/liegestuetze`);
  await expect(button(page, "Vormachen abspielen")).toBeVisible();
});

test("ein ganzes Training: Uhr, Pause, Neuladen, Kalorien und die Gewohnheit hakt sich ab", async ({ page, request }) => {
  test.setTimeout(90_000);
  const email = await signIn(page);
  const own = await data(request, email);
  await own.body();
  await own.habit("Lesen", "book");
  await page.goto(`${PATH}?plan=zuhause&tag=1`);
  await page.getByRole("button", { name: "Gewohnheit anlegen" }).click();
  await expect(page.getByRole("main")).toContainText("„Training“ hakt sich nach jedem Training selbst ab");
  await page.clock.install();
  await page.getByRole("link", { name: "Training starten" }).click();
  await button(page, "Los").click();
  await expect(heading(page, "Hampelmänner")).toBeVisible();
  const timer = page.getByRole("timer");
  await expect(timer).toContainText("Noch");
  await page.clock.fastForward(61_000);
  await expect(timer).toContainText("Pause");
  await page.clock.fastForward(16_000);
  await expect(heading(page, "Armkreisen")).toBeVisible();
  await button(page, "Anhalten").click();
  await expect(timer).toContainText("Angehalten");
  const held = await timer.innerText();
  await page.clock.fastForward(30_000);
  expect(await timer.innerText()).toBe(held);
  await page.reload();
  await expect(heading(page, "Armkreisen")).toBeVisible();
  await button(page, "Weiter").click();

  await train(page);
  await expect(heading(page, "Geschafft!")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("26 von 26");
  const kcal = Number((await page.getByText(/^\d+ kcal verbrannt$/).innerText()).match(/\d+/)![0]);
  expect(kcal).toBeGreaterThan(80);
  expect(kcal).toBeLessThan(400);
  await expect(page.getByRole("status").filter({ hasText: "„Training“ für heute abgehakt." })).toBeVisible();
  expect(await own.checks()).toEqual({ Lesen: 0, Training: 1 });
  await expect(page.getByText("Training gespeichert.")).toBeVisible();
  const [stored, ...others] = await own.workouts();
  expect(others).toEqual([]);
  expect(stored).toMatchObject({ name: "Drücken und Bauch", program: "zuhause", kcal });
  expect(stored!.sets.filter(({ exercise }) => exercise === "liegestuetze")).toEqual([1, 2, 3, 4].map((set) => ({ exercise: "liegestuetze", set, reps: 8 })));
  await page.getByRole("link", { name: "Fertig" }).click();
  await expect(heading(page, "Drücken und Bauch")).toBeVisible();
  await page.getByRole("link", { name: "Training starten" }).click();
  await expect(button(page, "Los")).toBeVisible();
});

test("ein anderer Plan startet neu, das offene Training bleibt zum Weitermachen", async ({ page }) => {
  await open(page, `${PATH}/start?plan=zuhause&tag=1`);
  await button(page, "Los").click();
  await button(page, "Übung auslassen").click();
  await expect(heading(page, "Armkreisen")).toBeVisible();
  await page.getByRole("link", { name: "Zurück zu Training" }).click();
  await page.getByRole("radio", { name: "Gym" }).check();
  await page.getByRole("link", { name: "Training starten" }).click();
  await expect(heading(page, "Oberkörper A")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("„Drücken und Bauch“ (Zuhause, Muskeln aufbauen) ist noch offen.");

  await page.getByRole("link", { name: "Weitermachen" }).click();
  await expect(heading(page, "Armkreisen")).toBeVisible();
  await expect(page.getByRole("timer")).toBeVisible();

  await page.goto(`${PATH}/start?plan=gym&tag=1`);
  await button(page, "Los").click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("link", { name: "Zurück zu Training" }).click();
  await expect(page.getByRole("radio", { name: "Gym" })).toBeChecked();
  await page.goto(`${PATH}/start?plan=zuhause&tag=1`);
  await expect(page.getByRole("main")).toContainText("„Oberkörper A“ (Gym, Muskeln aufbauen) ist noch offen.");
  await expectReadable(page, 4);

  // Auch ein anderes Ziel ist ein anderes Training.
  await page.goto(`${PATH}?plan=gym&tag=1`);
  await setup(page, async (sheet) => sheet.getByRole("radio", { name: "Abnehmen" }).check());
  await page.getByRole("link", { name: "Training starten" }).click();
  await expect(button(page, "Los")).toBeVisible();
  await page.getByRole("link", { name: "Weitermachen" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
});

test("Trainingstage und Dauer wählen: Tage, Umfang und Uhr richten sich danach", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-23T12:00:00+01:00"));
  await open(page, PATH);
  // Mittwoch: Das nächste Training ist am Donnerstag.
  await expect(page.getByRole("radio", { name: "Donnerstag, Oberkörper B" })).toBeChecked();
  await setup(page, async (sheet) => {
    for (const day of ["Montag", "Dienstag", "Donnerstag"]) await sheet.getByRole("checkbox", { name: day }).uncheck();
    // Der letzte Tag bleibt.
    await sheet.getByRole("checkbox", { name: "Freitag" }).click();
    await expect(sheet.getByRole("checkbox", { name: "Freitag" })).toBeChecked();
    await sheet.getByRole("checkbox", { name: "Mittwoch" }).check();
    await expect(sheet).toContainText("für den ganzen Körper");
    await sheet.getByRole("radio", { name: "30 Min." }).check();
  });
  const main = page.getByRole("main");
  await expect(main).toContainText("Mi, Fr, 30 Minuten");
  await expect(main).toContainText("Mittwoch, heute");
  await expect(main).toContainText("etwa 30 Minuten");
  await expect(page.getByRole("group", { name: "Trainingstag" }).getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("radio", { name: "Mittwoch, Ganzer Körper A" })).toBeChecked();
  await expect(main).toContainText("2-mal pro Woche");
  await page.reload();
  await expect(main).toContainText("Mi, Fr, 30 Minuten");
  await page.getByRole("radio", { name: "Freitag, Ganzer Körper B" }).check();
  await page.getByRole("link", { name: "Training starten" }).click();
  await button(page, "Los").click();
  await expect(page.getByRole("timer")).toBeVisible();
});

test("fehlt das Gewicht, trägt man es beim Training ein und sieht die Kalorien vorher, dabei und danach", async ({ page }) => {
  await open(page);
  const main = page.getByRole("main");
  await expect(main).not.toContainText("kcal");
  await button(page, "Kalorien anzeigen").click();
  const sheet = page.getByRole("dialog", { name: "Für deine Kalorien" });
  await sheet.getByLabel("Gewicht in kg").fill("8");
  await sheet.getByRole("button", { name: "Speichern" }).click();
  await expect(sheet).toContainText("Bitte prüf die Zahlen");
  await expectReadable(page, 4);
  await sheet.getByLabel("Gewicht in kg").fill("80,5");
  await sheet.getByLabel("Größe in cm").fill("180");
  await sheet.getByLabel("Alter in Jahren").fill("30");
  await sheet.getByRole("button", { name: "Speichern" }).click();
  await expect(sheet).toBeHidden();
  await expect(main).toContainText(/Etwa \d{3} kcal/);
  await page.getByRole("link", { name: "Training starten" }).click();
  await button(page, "Los").click();
  await expect(page.getByRole("timer")).toContainText(/\d+ kcal/);
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Training beenden").click();
  await expect(main).toContainText("kcal verbrannt");
});

test("das Gewicht aus dem Gewicht-Tab gilt sofort", async ({ page, request }) => {
  const email = await signIn(page);
  await (await data(request, email)).body();
  await page.goto(MONDAY);
  await expect(page.getByRole("main")).toContainText(/Etwa \d{3} kcal/);
  await expect(button(page, "Kalorien anzeigen")).toHaveCount(0);
});

test("zu kurz trainiert hakt nichts ab, und ohne Gewicht gibt es keine erfundenen Kalorien", async ({ page, request }) => {
  const email = await signIn(page);
  const own = await data(request, email);
  await own.habit("Sport", "dumbbell");
  await page.goto(`${PATH}/start?plan=gym&tag=1`);
  await button(page, "Los").click();
  await button(page, "Übung auslassen").click();
  await expect(heading(page, "Armkreisen")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Training beenden").click();
  await expect(heading(page, "Training beendet")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("fehlt noch dein Gewicht");
  await expect(page.getByRole("main")).not.toContainText("kcal");
  expect(await own.checks()).toEqual({ Sport: 0 });
});

test("letzte Trainings: leer, ansehen, löschen, und der andere sieht nichts", async ({ page, request, browser, baseURL }) => {
  const own = await data(request, await signIn(page));
  await page.goto(MONDAY);
  await expect(page.getByText("Nach deinem ersten Training stehen hier")).toBeVisible();
  // Nach Mitternacht begonnen, in der Nacht der Zeitumstellung: Es zählt der Tag am Ort.
  const [night, evening] = [crypto.randomUUID(), crypto.randomUUID()];
  await own.train({ id: night, started_at: "2026-10-24T22:30:00Z", name: "Oberkörper A", sets: [{ exercise: "armkreisen", set: 1, seconds: 45 }, { exercise: "bankdruecken", set: 1, reps: 8, weight: 62.5 }, { exercise: "bankdruecken", set: 2, reps: 7, weight: 62.5 }] });
  await own.train({ id: evening, started_at: "2026-10-26T18:00:00Z", name: "Beine und Gesäß", sets: [{ exercise: "luftkniebeuge", set: 1, reps: 20 }] });
  await page.reload();
  const rows = page.getByRole("list", { name: "Letzte Trainings" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Mo., 26. Oktober");
  await expect(rows.last()).toContainText("So., 25. Oktober");
  await expect(rows.last()).toContainText("60 Min. · 310 kcal · 2 Sätze");
  await rows.last().getByRole("link").click();
  await expect(heading(page, "Oberkörper A")).toBeVisible();
  await expect(page.getByRole("list", { name: "Sätze" }).getByRole("listitem").last()).toContainText("8 × 62,5 kg\n7 × 62,5 kg", { useInnerText: true });
  await expectReadable(page, 5);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signIn(other);
  expect((await other.goto(`${PATH}/verlauf/${night}`))!.status()).toBe(404);
  await other.context().close();

  page.once("dialog", (dialog) => dialog.dismiss());
  await button(page, "Training löschen").click();
  expect(await own.workouts()).toHaveLength(2);
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Training löschen").click();
  await expect(rows).toHaveCount(1);
  expect(await own.workouts()).toHaveLength(1);
});

/** Beginnt den Gym-Montag und geht bis zur Pause nach dem ersten Satz Bankdrücken. */
async function firstSet(page: Page) {
  await page.goto(`${PATH}/start?plan=gym&tag=1`);
  await button(page, "Los").click();
  for (const name of ["Früher fertig", "Pause beenden", "Früher fertig", "Pause beenden", "Satz geschafft"]) await button(page, name).click();
  return page.getByRole("group", { name: /^Geschafft: Bankdrücken/ });
}

test("Gewicht und Wiederholungen je Satz, und beim nächsten Mal steht alles schon da", async ({ page, request }) => {
  const own = await data(request, await signIn(page));
  const entry = await firstSet(page);
  const [weight, reps] = [entry.getByLabel("Gewicht", { exact: true }), entry.getByLabel("Wiederholungen", { exact: true })];
  await expect(weight).toHaveValue("");
  await expect(reps).toHaveValue("6");
  await expect(entry.getByRole("button", { name: "Gewicht: weniger" })).toBeDisabled();
  await weight.fill("600");
  await expect(entry).toContainText("0 bis 500");
  await weight.fill("61,25");
  await weight.press("Enter");
  await expect(weight).toHaveValue("61,25");
  await entry.getByRole("button", { name: "Gewicht: mehr" }).click();
  await entry.getByRole("button", { name: "Wiederholungen: mehr" }).click();
  await page.reload();
  await expect(weight).toHaveValue("63,75");
  await expect(reps).toHaveValue("7");

  // Der zweite Satz übernimmt das Gewicht. Niemand tippt etwas, es gilt der Vorschlag.
  await button(page, "Pause beenden").click();
  await button(page, "Satz geschafft").click();
  await expect(weight).toHaveValue("63,75");
  page.on("dialog", (dialog) => dialog.accept());
  await button(page, "Training beenden").click();
  await expect(page.getByText("Training gespeichert.")).toBeVisible();
  const bench = { exercise: "bankdruecken", weight: 63.75 };
  expect((await own.workouts()).map(({ sets }) => sets.filter(({ exercise }) => exercise === "bankdruecken"))).toEqual([[{ ...bench, set: 1, reps: 7 }, { ...bench, set: 2, reps: 6 }]]);

  await page.getByRole("link", { name: "Fertig" }).click();
  await expect(page.getByRole("list", { name: "Letzte Trainings" }).getByRole("listitem")).toHaveCount(1);
  await firstSet(page);
  await expect(page.getByRole("main")).toContainText("Zuletzt 6 × 63,75 kg");
  await expect(weight).toHaveValue("63,75");
  await expect(reps).toHaveValue("7");
  await weight.fill("130");
  await expect(entry.getByRole("status")).toContainText("Mehr als doppelt so viel");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`die Eingabe in der Pause ist auf schmalen Handys gut lesbar: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await signIn(page);
    const entry = await firstSet(page);
    await entry.getByLabel("Gewicht", { exact: true }).fill("162,75");
    await expectReadable(page, 8);
  });
}

test("ohne Netz geht das Training weiter, und der Haken kommt nach", async ({ page, request, context }) => {
  test.setTimeout(90_000);
  const email = await signIn(page);
  const own = await data(request, email);
  await own.habit("Sport", "dumbbell");
  // Vor dem Laden, sonst laufen die echten Zeitgeber der Seite weiter.
  await page.clock.install();
  await page.goto(`${PATH}/start?plan=zuhause&tag=4`);
  await button(page, "Los").click();
  await expect(heading(page, "Hampelmänner")).toBeVisible();
  await context.setOffline(true);
  await train(page);
  await expect(problem(page)).toContainText("noch nicht abgehakt");
  await expect(page.getByText("Wird gespeichert, sobald du wieder Netz hast.")).toBeVisible();
  expect(await own.workouts()).toEqual([]);
  await context.setOffline(false);
  await expect(page.getByText("Training gespeichert.")).toBeVisible();
  expect(await own.workouts()).toHaveLength(1);
  await expect(page.getByRole("status").filter({ hasText: "„Sport“ für heute abgehakt." })).toBeVisible();
  expect(await own.checks()).toEqual({ Sport: 1 });
});

test("lehnt der Server ein Training ab, lässt es sich verwerfen und gilt nicht als gespeichert", async ({ page, request, context }) => {
  const own = await data(request, await signIn(page));
  await firstSet(page);
  await context.setOffline(true);
  page.on("dialog", (dialog) => dialog.accept());
  await button(page, "Training beenden").click();
  await expect(page.getByText("Wird gespeichert, sobald du wieder Netz hast.")).toBeVisible();
  // Als käme es aus einer alten Fassung der App: Den Namen lehnt der Server ab.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith("training-wartet:"))!;
    localStorage.setItem(key, localStorage.getItem(key)!.replace("Oberkörper A", ""));
    // Sonst weiß die offene Seite nichts davon und sendet noch den alten Stand.
    window.dispatchEvent(new StorageEvent("storage"));
  });
  await context.setOffline(false);
  await page.reload();
  await button(page, "Verwerfen").click();
  await expect(page.getByText("Training verworfen.")).toBeVisible();
  await expect(page.getByText("Training gespeichert.")).toHaveCount(0);
  expect(await own.workouts()).toEqual([]);
});

test("ohne Anmeldung geht es zur Anmeldung", async ({ page }) => {
  for (const path of [PATH, `${PATH}/start`, `${PATH}/uebungen`, `${PATH}/uebungen/liegestuetze`, `${PATH}/verlauf/${crypto.randomUUID()}`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/anmelden/);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const [name, path, atLeast] of [["Plan", `${PATH}?plan=zuhause&tag=2`, 30], ["Liste", `${PATH}/uebungen`, 30], ["Übung", `${PATH}/uebungen/bankdruecken`, 10], ["Start", `${PATH}/start?plan=zuhause&tag=2`, 4], ["Läuft", `${PATH}/start?plan=zuhause&tag=2`, 8]] as const) {
    test(`gut lesbar auf kleinen Bildschirmen und mit größter Schrift: ${name}, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 568 });
      await open(page, path);
      // Alle Zeilen sehen gleich aus, ein paar genügen.
      if (name === "Liste") await page.getByRole("searchbox").fill("liegestütze");
      if (name === "Läuft") {
        await button(page, "Los").click();
        await button(page, "Früher fertig").click();
      }
      await expectReadable(page, atLeast);
    });
  }
}
