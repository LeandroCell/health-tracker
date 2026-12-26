import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { localDay } from "../../diagramme/zeitraum";
import { momentOf } from "../../heute/bericht";
import { shiftDay } from "../../heute/rechnen";
import { createKey, expectReadable, packet, setBroken, signIn } from "../support/konto";

const API = "http://localhost:3211";
const today = () => localDay(new Date(), "Europe/Berlin");
const moment = () => momentOf(new Date(), "Europe/Berlin");
const rows = (page: Page, title: string) => page.getByRole("region", { name: title, exact: true }).getByRole("listitem");
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Trägt mit der Anmeldung dieser Person etwas ein, wie ein zweites Gerät. */
async function device(request: APIRequestContext, email: string) {
  const headers = { apikey: "sb_publishable_test" };
  const session = await (await request.post(`${API}/auth/v1/token?grant_type=password`, { headers, data: { email, password: "richtiges-passwort" } })).json();
  const post = async (path: string, data: object) => {
    const answer = await request.post(`${API}/rest/v1/${path}`, { headers: { ...headers, authorization: `Bearer ${session.access_token}` }, data });
    expect(answer.ok(), await answer.text()).toBe(true);
  };
  return {
    entry: (occurred_at: string, values: object) =>
      post("entries", { id: crypto.randomUUID(), occurred_at, time_zone: "Europe/Berlin", mood: null, energy: null, stress: null, caffeine_mg: null, alcohol_drinks: null, breathing_minutes: null, meditation_minutes: null, note: null, custom: {}, ...values }),
    async habit(name: string, day: string) {
      const id = crypto.randomUUID();
      await post("habits", { id, name, symbol: "leaf", weekly_goal: 7 });
      await post("habit_checks", { habit_id: id, day });
    },
  };
}

/** 20 gewöhnliche Tage und die letzte Nacht mit Phasen, im Winter von 23 bis 6:20 Uhr. */
async function sendNight(request: APIRequestContext, key: string) {
  const day = today();
  const start = Date.parse(`${shiftDay(day, -1)}T22:00:00Z`);
  const at = (minutes: number) => new Date(start + minutes * 60_000).toISOString();
  const sleepSegments = ([["core", 0, 120], ["deep", 120, 210], ["awake", 210, 230], ["core", 230, 350], ["rem", 350, 440]] as const).map(([phase, from, to]) => ({ phase, start: at(from), end: at(to) }));
  const dailyMetrics = Array.from({ length: 21 }, (_, ago) => shiftDay(day, -ago)).flatMap((of) => [
    { day: of, metric: "sleep_minutes", value: 420 }, { day: of, metric: "resting_hr", value: of === day ? 50 : 55 }, { day: of, metric: "hrv_sdnn", value: 60 },
    ...(of === day ? [] : [{ day: of, metric: "steps", value: 8123 }]),
  ]);
  const answer = await request.post("/api/ingest", { data: { ...packet, dailyMetrics, sleepSegments }, headers: { authorization: `Bearer ${key}` } });
  expect(answer.status()).toBe(200);
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "numeric", minute: "2-digit" }).replace(/^0(\d)/, "$1");

test("ein neues Konto sieht beide Seiten ohne erfundene Werte", async ({ page }) => {
  await signIn(page);
  await page.goto("/morgen");
  await expect(page.getByRole("heading", { level: 1, name: "Morgenbericht" })).toBeVisible();
  await expect(page.getByText("Die letzte Nacht ist noch nicht da.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Letzte Nacht" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Gestern" })).toHaveCount(0);

  await page.goto("/abend");
  await expect(page.getByRole("heading", { level: 3, name: "Noch kein Eintrag" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Die Sonne auf ihrem Weg durch den Tag", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Eintrag hinzufügen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tagebuch" })).toBeVisible();
});

test("Morgenbericht mit Nacht, Erholung und dem, was gestern war", async ({ page, request }) => {
  const email = await signIn(page);
  await sendNight(request, await createKey(page));
  const [other, yesterday] = [await device(request, email), shiftDay(today(), -1)];
  await other.habit("Dehnen", yesterday);
  await other.entry(`${yesterday}T12:00:00Z`, { mood: 4, caffeine_mg: 90, note: "Nur für mich" });
  await page.goto("/morgen");

  const [asleep, awake] = [clock(`${yesterday}T22:00:00Z`), clock(`${today()}T05:20:00Z`)];
  await expect(page.getByRole("img", { name: `Nacht von ${asleep} bis ${awake} Uhr` })).toBeVisible();
  await expect(page.getByText("geschlafen, wie sonst")).toBeVisible();
  await expect(rows(page, "Letzte Nacht")).toHaveText([/Erholung.*Ruhigerer Puls\..*Gut/, /Phasen.*Tief 1:30, REM 1:30, Kern 4:00/]);
  await expect(rows(page, "Gestern")).toHaveText([/Schritte.*8\.123/, /Gewohnheiten.*Dehnen.*1 abgehakt/, /Stimmung.*gut/, /Koffein.*90 mg/]);
  await expect(page.getByText("Nur für mich")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Heute abhaken" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link", { name: "Heute" })).toHaveAttribute("aria-current", /page|true/);

  await rows(page, "Letzte Nacht").getByRole("link", { name: "Phasen" }).click();
  await expect(page.getByRole("region", { name: "Phasen dieser Nacht" })).toBeVisible();
});

test("solange die letzte Nacht fehlt, steht dort auch keine Erholung von gestern", async ({ page, request }) => {
  const email = await signIn(page);
  const key = await createKey(page);
  const yesterday = shiftDay(today(), -1);
  const dailyMetrics = Array.from({ length: 21 }, (_, ago) => shiftDay(yesterday, -ago)).flatMap((day) => [{ day, metric: "sleep_minutes", value: 420 }, { day, metric: "resting_hr", value: 55 }]);
  expect((await request.post("/api/ingest", { data: { ...packet, dailyMetrics, sleepSegments: [] }, headers: { authorization: `Bearer ${key}` } })).status()).toBe(200);
  // Gestern gab es nur eine Notiz. Daraus wird ein Satz, keine leere Liste.
  await (await device(request, email)).entry(`${yesterday}T12:00:00Z`, { note: "Nur für mich" });
  await page.goto("/morgen");
  await expect(page.getByText("Die letzte Nacht ist noch nicht da.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Letzte Nacht" })).toHaveCount(0);
  await expect(page.getByText("1 Eintrag. Notizen und eigene Felder stehen im Tagebuch.")).toBeVisible();
  await expect(rows(page, "Gestern")).toHaveCount(0);
  await expect(page.getByText("Nur für mich")).toHaveCount(0);
});

test("Rückblick zeigt nur Einträge seines Tages und nichts vom anderen Konto", async ({ page, request, browser }) => {
  const email = await signIn(page);
  const other = await device(request, email);
  const { day } = moment();
  // Mittags am gezeigten Tag, dazu einer am Tag danach und einer am Tag davor.
  await other.entry(`${day}T11:00:00Z`, { mood: 5, caffeine_mg: 80 });
  await other.entry(`${day}T11:30:00Z`, { caffeine_mg: 120, breathing_minutes: 4 });
  await other.entry(`${shiftDay(day, -1)}T11:00:00Z`, { alcohol_drinks: 2 });
  await other.entry(`${shiftDay(day, 1)}T11:00:00Z`, { alcohol_drinks: 3 });
  await page.goto("/abend");
  const title = day === today() ? "Heute" : "Gestern";
  await expect(rows(page, title)).toHaveText([/Stimmung.*sehr gut/, /Koffein.*Zuletzt um .*200 mg/, /Atmen und Meditation.*4 Min\./]);
  await expect(page.getByText("2 Einträge im Tagebuch")).toBeVisible();

  const stranger = await (await browser.newContext()).newPage();
  await signIn(stranger);
  await stranger.goto("/abend");
  await expect(stranger.getByRole("heading", { level: 3, name: "Noch kein Eintrag" })).toBeVisible();
  await stranger.context().close();
});

test("fällt nur ein Teil aus, bleibt der Rest stehen", async ({ page, request }) => {
  const email = await signIn(page);
  await sendNight(request, await createKey(page));
  await (await device(request, email)).entry(`${moment().day}T11:00:00Z`, { mood: 5 });
  await setBroken(request, email, "sleep_segments");
  await page.goto("/morgen");
  await expect(page.getByText("Deine Schlafphasen lassen sich gerade nicht laden.")).toBeVisible();
  await expect(page.getByText("geschlafen, wie sonst")).toBeVisible();
  await expect(rows(page, "Letzte Nacht")).toHaveText([/Erholung.*Gut/]);
  await page.goto("/abend");
  await expect(page.getByText("Deine Schlafphasen lassen sich gerade nicht laden.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "sehr gut" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Erholung" })).toContainText("Gut");

  await setBroken(request, email, "entries");
  await page.goto("/abend");
  await expect(page.getByText("Dein Tagebuch lässt sich gerade nicht laden.")).toBeVisible();
  await expect(page.getByText("Noch kein Eintrag")).toHaveCount(0);
  await page.goto("/morgen");
  await expect(rows(page, "Letzte Nacht")).toHaveCount(2);
  await expect(rows(page, "Gestern")).toHaveText([/Schritte.*8\.123/]);
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Erholung" })).toContainText("Gut");
});

test("„Heute“ zeigt die Karte passend zur Tageszeit", async ({ page }) => {
  await signIn(page);
  const { part } = moment();
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Erholung" })).toBeVisible();
  // Genau an einer Grenze kann die Seite schon weiter sein als der Test.
  test.skip(part !== moment().part, "Die Tageszeit hat gerade gewechselt.");
  await expect(page.getByRole("link", { name: /^Morgenbericht/ })).toHaveCount(part === "morning" ? 1 : 0);
  await expect(page.getByRole("link", { name: /^Rückblick/ })).toHaveCount(part === "evening" ? 1 : 0);
  if (!part) return;
  await page.getByRole("link", { name: /^(Morgenbericht|Rückblick)/ }).click();
  await expect(page).toHaveURL(part === "morning" ? "/morgen" : "/abend");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar und nichts ragt hinaus, ${colorScheme}`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme });
    const email = await signIn(page);
    await sendNight(request, await createKey(page));
    await (await device(request, email)).entry(`${moment().day}T11:00:00Z`, { mood: 3 });
    await page.setViewportSize({ width: 320, height: 660 });
    for (const path of ["/morgen", "/abend"]) {
      await page.goto(path);
      await expect(page.locator("canvas").first()).toBeVisible();
      await expectReadable(page, 8);
      expect(await overflow(page), path).toBe(0);
    }
  });
}

test("bei doppelter Schrift passt der Text ins Bild, und beim Zurückkehren bleibt das Bild stehen", async ({ page, request, browserName }) => {
  // Das simulierte iPhone hat nicht überall eine Grafikkarte. Dort bleibt der Verlauf darunter.
  const expectDrawn = async () => { if (browserName === "chromium") await expect(canvas).toHaveAttribute("data-drawn", ""); };
  await signIn(page);
  await sendNight(request, await createKey(page));
  await page.goto("/morgen");
  const canvas = page.locator("canvas").first();
  // Die Breite setzt erst die fertig aufgebaute Seite. Vorher tauscht React das vorläufige Bild noch aus.
  await expect(canvas).toHaveAttribute("width", /\d/);
  await expectDrawn();
  await canvas.evaluate((element) => { element.dataset.same = ""; });
  const refreshed = page.waitForResponse((response) => new URL(response.url()).pathname === "/morgen");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await (await refreshed).finished();
  await expect(canvas).toHaveAttribute("data-same", "");
  await expectDrawn();

  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const room = await page.getByText("geschlafen, wie sonst").evaluate((text) => {
    const sky = text.closest("[data-part]")!.getBoundingClientRect();
    return sky.bottom - text.getBoundingClientRect().bottom;
  });
  expect(room).toBeGreaterThan(100);
});
