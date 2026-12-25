import { type Page, expect, test } from "@playwright/test";
import { expectReadable, problem, setBroken, signIn } from "../support/konto";

test.use({ timezoneId: "Europe/Berlin" });

/**
 * Echte Push-Dienste gibt es im Test nicht. Nachgebildet werden die Erlaubnis und die Anmeldung beim Dienst,
 * gespeichert im Browser, damit sie wie auf einem echten Gerät das Neuladen und Abmelden überstehen.
 */
async function fakePush(page: Page, { permission = "default", answer = "granted", supported = true } = {}) {
  await page.context().addInitScript(({ permission, answer, supported }) => {
    if (!supported) {
      for (const name of ["PushManager", "Notification"]) Reflect.deleteProperty(window, name);
      return;
    }
    const log = (step: string) => localStorage.setItem("fake-log", `${localStorage.getItem("fake-log") ?? ""} ${step}`.trim());
    const current = () => localStorage.getItem("fake-push");
    const subscription = (endpoint: string) => ({
      endpoint,
      unsubscribe: async () => {
        log("unsubscribe");
        if (current() === endpoint) localStorage.removeItem("fake-push");
        return true;
      },
    });
    const pushManager = {
      getSubscription: async () => (current() ? subscription(current()!) : null),
      subscribe: async ({ userVisibleOnly, applicationServerKey }: PushSubscriptionOptionsInit) => {
        // Ein öffentlicher Schlüssel für P-256 hat 65 Bytes und beginnt mit 4.
        const key = applicationServerKey as Uint8Array;
        if (!userVisibleOnly || key.length !== 65 || key[0] !== 4) throw new DOMException("falscher Schlüssel", "InvalidAccessError");
        log("subscribe");
        const endpoint = `https://web.push.apple.com/${crypto.randomUUID()}`;
        localStorage.setItem("fake-push", endpoint);
        return subscription(endpoint);
      },
    };
    const registration = { pushManager };
    Object.defineProperty(window, "PushManager", { configurable: true, value: class PushManager {} });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: {
        get permission() {
          return localStorage.getItem("fake-permission") ?? permission;
        },
        requestPermission: async () => {
          log("requestPermission");
          if ((localStorage.getItem("fake-permission") ?? permission) === "default") localStorage.setItem("fake-permission", answer);
          return localStorage.getItem("fake-permission");
        },
      },
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { ready: Promise.resolve(registration), getRegistration: async () => registration, register: async () => registration },
    });
  }, { permission, answer, supported });
}

const reminderSwitch = (page: Page) => page.getByRole("switch", { name: "Auf diesem Gerät erinnern" });
const time = (page: Page) => page.getByLabel("Uhrzeit");
const testButton = (page: Page) => page.getByRole("button", { name: "Testmitteilung schicken" });
const stored = (page: Page) => page.evaluate(() => localStorage.getItem("fake-push"));
const steps = (page: Page) => page.evaluate(() => localStorage.getItem("fake-log"));
const exported = async (page: Page) => (await (await page.request.get("/konto/export")).json()).daten as { reminders: object[]; push_devices: object[] };
const saved = (page: Page) => page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/konto"));

/** Schaltet um und wartet, bis der Server geantwortet hat. */
async function toggle(page: Page, { keyboard = false } = {}) {
  const answer = saved(page);
  if (keyboard) {
    await reminderSwitch(page).focus();
    await page.keyboard.press("Space");
  } else await reminderSwitch(page).click();
  await (await answer).finished();
}

async function setTime(page: Page, value: string) {
  await time(page).fill(value);
  await time(page).blur();
}

test("einschalten, neu laden, Uhrzeit ändern und per Tastatur ausschalten", async ({ page }) => {
  await fakePush(page);
  await signIn(page);
  await expect(reminderSwitch(page)).not.toBeChecked();
  await expect(time(page)).toHaveCount(0);

  await toggle(page);
  await expect(reminderSwitch(page)).toBeChecked();
  const endpoint = await stored(page);
  expect(endpoint).toMatch(/^https:\/\/web\.push\.apple\.com\/[\w-]+$/);
  // Zuerst die Erlaubnis, sonst lehnt iOS ab.
  expect(await steps(page)).toBe("requestPermission subscribe");
  expect(await exported(page)).toMatchObject({ reminders: [{ remind_at: "20:00:00", time_zone: "Europe/Berlin" }], push_devices: [{ endpoint }] });

  await page.reload();
  await expect(reminderSwitch(page)).toBeChecked();
  await expect(time(page)).toHaveValue("20:00");

  let posts = 0;
  page.on("request", (request) => request.method() === "POST" && request.url().endsWith("/konto") && posts++);
  const answer = saved(page);
  await setTime(page, "21:15");
  await (await answer).finished();
  expect(posts).toBe(1);
  await page.reload();
  await expect(time(page)).toHaveValue("21:15");
  expect((await exported(page)).reminders).toMatchObject([{ remind_at: "21:15:00" }]);

  await toggle(page, { keyboard: true });
  await expect(reminderSwitch(page)).not.toBeChecked();
  await expect(time(page)).toHaveCount(0);
  expect(await stored(page)).toBeNull();
  // Die Uhrzeit bleibt, sonst käme nach dem Wiedereinschalten am selben Tag eine zweite Erinnerung.
  expect(await exported(page)).toMatchObject({ reminders: [{ remind_at: "21:15:00" }], push_devices: [] });
  await page.reload();
  await expect(reminderSwitch(page)).not.toBeChecked();
  await toggle(page);
  await expect(time(page)).toHaveValue("21:15");
});

test("Einschalten auf einer länger offenen Seite ändert die Uhrzeit nicht", async ({ page }) => {
  await fakePush(page);
  await signIn(page);
  const second = await page.context().newPage();
  await second.goto("/konto");
  await toggle(second);
  const answer = saved(second);
  await setTime(second, "21:15");
  await (await answer).finished();

  await toggle(page);
  await expect(time(page)).toHaveValue("21:15");
  expect((await exported(page)).reminders).toMatchObject([{ remind_at: "21:15:00" }]);
});

test("eine falsche Uhrzeit wird nicht gespeichert", async ({ page }) => {
  await fakePush(page);
  await signIn(page);
  await toggle(page);
  for (const wrong of ["23:45", ""]) {
    await setTime(page, wrong);
    await expect(time(page)).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("region", { name: "Erinnerung" }).getByRole("alert")).toContainText("23:30");
  }
  expect((await exported(page)).reminders).toMatchObject([{ remind_at: "20:00:00" }]);

  const answer = saved(page);
  await setTime(page, "23:30");
  await (await answer).finished();
  await expect(time(page)).not.toHaveAttribute("aria-invalid");
  expect((await exported(page)).reminders).toMatchObject([{ remind_at: "23:30:00" }]);
});

test("verweigert das Gerät die Erlaubnis, bleibt die Erinnerung aus und der Schalter gesperrt", async ({ page }) => {
  await fakePush(page, { answer: "denied" });
  await signIn(page);
  await reminderSwitch(page).click();
  await expect(page.getByRole("status").filter({ hasText: "Mitteilungen sind für diese App ausgeschaltet. Erlaube sie in den Einstellungen des Geräts." })).toBeVisible();
  await expect(reminderSwitch(page)).not.toBeChecked();
  await expect(reminderSwitch(page)).toBeDisabled();
  expect(await stored(page)).toBeNull();
  expect((await exported(page)).push_devices).toEqual([]);
});

test("schon vorher verweigert: Hinweis gleich beim Öffnen", async ({ page }) => {
  await fakePush(page, { permission: "denied" });
  await signIn(page);
  await expect(page.getByRole("main")).toContainText("Mitteilungen sind für diese App ausgeschaltet.");
  await expect(reminderSwitch(page)).toBeDisabled();
});

test("ein Browser ohne Mitteilungen sagt, woran es liegt", async ({ page }, { project }) => {
  await fakePush(page, { supported: false });
  await signIn(page);
  const text = project.name === "iphone" ? "Auf dem iPhone geht das nur in der App vom Home-Bildschirm." : "Dieser Browser kann keine Mitteilungen empfangen.";
  await expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
  await expect(reminderSwitch(page)).toBeDisabled();
  await expect(reminderSwitch(page)).not.toBeChecked();
});

test("klappt das Speichern nicht, wird das Gerät wieder abgemeldet", async ({ page, request }) => {
  await fakePush(page);
  const email = await signIn(page);
  await setBroken(request, email, true);
  await toggle(page);
  await expect(problem(page)).toContainText("Das hat nicht geklappt");
  await expect(reminderSwitch(page)).not.toBeChecked();
  expect(await stored(page)).toBeNull();
  await setBroken(request, email, false);

  await page.route("**/konto", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await reminderSwitch(page).click();
  await expect(problem(page)).toContainText("Keine Verbindung");
  await expect(reminderSwitch(page)).not.toBeChecked();
  expect(await stored(page)).toBeNull();
  await page.unroute("**/konto");

  await page.reload();
  await expect(reminderSwitch(page)).not.toBeChecked();
  expect(await exported(page)).toMatchObject({ push_devices: [] });
});

test("Abmelden meldet auch das Gerät ab, das andere Konto bekommt eine eigene Adresse", async ({ page }) => {
  await fakePush(page);
  await signIn(page);
  await toggle(page);
  const first = await stored(page);
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL("/anmelden");
  // Sonst kämen hier weiter die Erinnerungen des ersten Kontos an.
  expect(await stored(page)).toBeNull();

  await signIn(page);
  await expect(reminderSwitch(page)).toBeEnabled();
  await expect(reminderSwitch(page)).not.toBeChecked();
  await toggle(page);
  await expect(reminderSwitch(page)).toBeChecked();
  const second = await stored(page);
  expect(second).not.toBe(first);
  expect(await steps(page)).toBe("requestPermission subscribe unsubscribe requestPermission subscribe");
  expect((await exported(page)).push_devices).toMatchObject([{ endpoint: second }]);
});

test("die Testmitteilung geht nur an ein angemeldetes Gerät", async ({ page }) => {
  await fakePush(page);
  await signIn(page);
  await toggle(page);
  // Auf einer zweiten Seite ausgeschaltet, die erste weiß davon noch nichts.
  const second = await page.context().newPage();
  await second.goto("/konto");
  await expect(reminderSwitch(second)).toBeChecked();
  await toggle(second);
  expect((await exported(page)).push_devices).toEqual([]);

  await testButton(page).click();
  await expect(problem(page)).toContainText("nicht mehr angemeldet");
  await expect(reminderSwitch(page)).not.toBeChecked();
});

test("Alle Daten löschen vergisst auch die Erinnerung", async ({ page }) => {
  await fakePush(page);
  await signIn(page);
  await toggle(page);
  await page.getByRole("link", { name: "Alle Daten löschen" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "deine Erinnerung und die Geräte dafür" })).toBeVisible();
  await page.getByLabel(/Tippe zur Bestätigung/).fill("löschen");
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page.getByRole("status")).toContainText("gelöscht");
  await page.goto("/konto");
  await expect(reminderSwitch(page)).not.toBeChecked();
  expect(await exported(page)).toMatchObject({ reminders: [], push_devices: [] });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`eingeschaltet ist alles gut lesbar, auch mit größter Schrift auf 320 px: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await fakePush(page);
    await signIn(page);
    await toggle(page);
    await expect(time(page)).toBeVisible();
    await expectReadable(page, 10);
  });
}

test("beim Laden verrutscht nichts, worauf man gerade tippt", async ({ page }) => {
  await signIn(page);
  await page.addInitScript(() => {
    const places = new Set<string>();
    Object.assign(window, { places });
    const look = () => {
      const row = document.querySelector('a[href="/tagebuch"]');
      const out = [...document.querySelectorAll("button")].find(({ textContent }) => textContent === "Abmelden");
      if (row && out) places.add([row, out].map((element) => Math.round(element.getBoundingClientRect().top + scrollY)).join());
      requestAnimationFrame(look);
    };
    look();
  });
  // Der Hinweis erscheint erst im Browser, der Server kennt das Gerät nicht.
  await fakePush(page, { supported: false });
  await page.goto("/konto");
  await expect(page.getByText(/Dieser Browser kann keine Mitteilungen empfangen|nur in der App vom Home-Bildschirm/)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { places: Set<string> }).places.size)).toBe(1);
});
