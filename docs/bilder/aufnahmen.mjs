// Macht titel-*.webp und funktionen-*.webp für das README: startet die App, füllt zwei Konten mit erfundenen Werten und fotografiert sie.
// Aufruf nach `npm run build`: node docs/bilder/aufnahmen.mjs. Dauert unter einer Minute und erreicht nie ein echtes Projekt.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const [PORT, AUTH] = [3220, 3221];
const DAY = 864e5;
const midnight = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
// Fotografiert wird immer am Abend um 20:40 Uhr (Winterzeit), egal wann das Skript läuft. Dafür geht nur in den beiden Testservern die Uhr anders.
const evening = midnight + (19 * 60 + 40) * 6e4;
const clock = `const R=Date,by=${evening - Date.now()},now=()=>R.now()+by;function D(...a){return new.target?Reflect.construct(R,a.length?a:[now()],new.target):new R(now()).toString()}D.prototype=R.prototype;D.parse=R.parse;D.UTC=R.UTC;D.now=now;globalThis.Date=D`;
const env = {
  ...process.env, TZ: "UTC", NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(clock)}`, SUPABASE_URL: `http://localhost:${AUTH}`, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", SUPABASE_SECRET_KEY: "sb_secret_test",
  FOTO_SCHLUESSEL: Buffer.alloc(32, "test").toString("base64"),
};
const servers = [["tests/support/anmeldung-server.mjs", AUTH], ["node_modules/next/dist/bin/next", "start", "--port", PORT]]
  .map((args) => spawn(process.execPath, args.map(String), { env, stdio: ["ignore", "ignore", "inherit"] }));
const ready = async (url) => {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(url).then((answer) => answer.ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Nicht erreichbar: ${url}`);
};

/** Immer dieselben „Zufallszahlen“, damit ein neuer Lauf dieselben Werte zeigt. */
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const around = (middle, spread) => Math.round(middle + (random() - 0.5) * 2 * spread);
const dayBefore = (ago) => new Date(midnight - ago * DAY).toISOString().slice(0, 10);

/** Eine erfundene Nacht in Zyklen von rund anderthalb Stunden: tief am Anfang, REM am Ende. */
function phases(ago, late, minutes) {
  const start = midnight - ago * DAY - 100 * 6e4 + late * 6e4;
  const list = [];
  let at = 0;
  const push = (phase, wanted) => {
    const length = Math.min(Math.max(2, Math.round(wanted * 2) / 2), minutes - at);
    if (length <= 0) return;
    list.push({ phase, start: new Date(start + at * 6e4).toISOString(), end: new Date(start + (at + length) * 6e4).toISOString() });
    at += length;
  };
  for (let cycle = 0; at < minutes; cycle++) {
    push("core", 12 + random() * 14);
    if (cycle < 3) push("deep", (42 - cycle * 13) * (0.8 + random() * 0.4));
    push("core", 12 + random() * 16);
    if (random() > 0.35) push("awake", 2 + random() * 5);
    push("rem", (9 + cycle * 8) * (0.8 + random() * 0.4));
  }
  while (list.at(-1).phase === "awake") list.pop();
  return list;
}

// Einmal gewürfelt, damit Hell und Dunkel dieselben Werte zeigen.
const earlier = Array.from({ length: 34 }, (_, index) => index + 1);
const dailyMetrics = [
  ...earlier.flatMap((ago) => [["resting_hr", around(55, 2)], ["hrv_sdnn", around(60, 5)], ["steps", around(8200, 2600)]].map(([metric, value]) => ({ day: dayBefore(ago), metric, value }))),
  ...[["resting_hr", 51], ["hrv_sdnn", 63], ["steps", 9340]].map(([metric, value]) => ({ day: dayBefore(0), metric, value })),
];
const nights = [...earlier.map((ago) => phases(ago, around(50, 35) + (ago % 7 === 5 ? 70 : 0), around(455, 35))), phases(0, 20, 520)];
/** Zehn Wochen Wiegen, mit dem üblichen Auf und Ab. */
const weights = Array.from({ length: 15 }, (_, index) => 70 - index * 5).map((ago) => [dayBefore(ago), Math.round((84 + (ago / 70) ** 1.3 * 6 + (random() - 0.5) * 1.1) * 10) / 10]);

/** Zwölf erfundene Wochen je Gewohnheit, Montag zuerst, die letzte ist die laufende. Von Hand gehen nur sieben Tage, deshalb direkt in die Datenbank. */
const habits = [["Dehnen", "leaf", 3, "1010100 0100100 1010010 1101000 0010101 1010100 1001001 0110100 1010110 1011000 0101010 1010101"], ["Lesen", "book", 5, "0110010 1011000 1101100 0110111 1100110 1111100 1011011 1110110 0111110 1101110 1111100 1101101"]];
/** Tage zurück, Uhrzeit, Stimmung, Energie, Stress und was sonst dazugehört. */
const diary = [
  [0, "08:40", null, null, null, { caffeine_mg: 90 }], [0, "12:30", 4, 4, 2], [0, "18:10", null, null, null, { breathing_minutes: 5 }], [0, "20:20", 5, 4, 1],
  [1, "09:10", 3, 3, 3, { caffeine_mg: 160 }], [1, "21:30", 4, 5, 2], [2, "19:00", 1, 1, 5], [3, "13:15", 3, 2, 3], [3, "22:00", 5, 5, 1, { alcohol_drinks: 1 }],
  [4, "20:15", 4, 4, 1], [5, "18:45", 2, 3, 4], [6, "21:10", 3, 4, 2], [7, "12:00", 2, 2, 3], [8, "20:30", 5, 3, 1], [9, "19:40", 3, 3, 2],
];
/** Ein erfundener Tag: Uhrzeit, Name, Menge in Gramm, dann je 100 g kcal, Fett, Kohlenhydrate und Eiweiß. */
const meals = [["08:30", "Haferflocken", 80, 370, 7, 59, 13.5], ["08:30", "Joghurt", 200, 62, 3.5, 4, 3.5], ["12:45", "Reis mit Hähnchen", 450, 145, 3.5, 18, 10.5], ["16:00", "Banane", 120, 89, 0.3, 20, 1.1], ["19:10", "Vollkornbrot mit Käse", 180, 265, 9.5, 31, 12.5]];
async function fillByHand(email) {
  const headers = { "content-type": "application/json", apikey: "sb_publishable_test" };
  const post = async (path, body) => {
    const answer = await fetch(`http://localhost:${AUTH}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
    if (!answer.ok) throw new Error(await answer.text());
    return answer;
  };
  headers.authorization = `Bearer ${(await (await post("/auth/v1/token?grant_type=password", { email, password: "richtiges-passwort" })).json()).access_token}`;
  for (const [index, [ago, clock, mood, energy, stress, more]] of diary.entries())
    // Feste Kennungen, denn aus ihnen ergibt sich der Platz jedes Tropfens. Hell und Dunkel zeigen so dasselbe Bild.
    await post("/rest/v1/entries", { id: `${(Math.imul(index + 1, 2654435761) >>> 0).toString(16).padStart(8, "0")}-${email.includes("dark") ? "a" : "b"}${String(index).padStart(3, "0")}-4111-8111-${(Math.imul(index + 5, 1597334677) >>> 0).toString(16).padStart(8, "0")}1111`, occurred_at: `${dayBefore(ago)}T${clock}:00+01:00`, time_zone: "Europe/Berlin", custom: {}, mood, energy, stress, caffeine_mg: null, alcohol_drinks: null, breathing_minutes: null, meditation_minutes: null, note: null, ...more });
  for (const [clock, name, amount, kcal, fat, carbohydrates, protein] of meals)
    await post("/rest/v1/food_log", { id: crypto.randomUUID(), occurred_at: `${dayBefore(0)}T${clock}:00+01:00`, time_zone: "Europe/Berlin", name, amount, unit: "g", kcal, fat, carbohydrates, protein });
  for (const clock of ["09:00", "11:30", "14:00", "17:30", "19:00"])
    await post("/rest/v1/food_log", { id: crypto.randomUUID(), occurred_at: `${dayBefore(0)}T${clock}:00+01:00`, time_zone: "Europe/Berlin", name: "Wasser", amount: 350, unit: "ml", water: true });
  await post("/rest/v1/nutrition_goals", { kcal: 2200, protein: 120, fat: 70, carbohydrates: 260, water: 2500 });
  const weekday = (new Date(midnight).getUTCDay() + 6) % 7;
  for (const [name, symbol, weekly_goal, weeks] of habits) {
    const id = crypto.randomUUID();
    await post("/rest/v1/habits", { id, name, symbol, weekly_goal });
    for (const [index, check] of [...weeks.replaceAll(" ", "")].entries()) {
      const ago = 77 + weekday - index;
      if (check === "1" && ago >= 0) await post("/rest/v1/habit_checks", { habit_id: id, day: dayBefore(ago) });
    }
  }
}

async function fill(page, email) {
  await page.goto("/anmelden");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort").fill("richtiges-passwort");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Heute" }).waitFor();
  await page.goto("/konto");
  await page.getByRole("button", { name: "Schlüssel erstellen" }).click();
  const key = await page.getByLabel("Dein neuer Schlüssel").inputValue();
  const packets = [{ dailyMetrics }, ...nights.map((sleepSegments) => ({ dailyMetrics: [], sleepSegments }))];
  for (const packet of packets) {
    const answer = await page.request.post("/api/ingest", { data: { schemaVersion: 1, source: "apple", timeZone: "Europe/Berlin", ...packet }, headers: { authorization: `Bearer ${key}` } });
    if (!answer.ok()) throw new Error(await answer.text());
  }

  await fillByHand(email);
  await page.goto("/trends/gewicht");
  await page.getByLabel("Größe in cm").fill("180");
  await page.getByLabel("Alter").fill("30");
  await page.getByRole("button", { name: "Profil speichern" }).click();
  await page.getByRole("heading", { name: "Noch keine Messung" }).waitFor();
  const dialog = page.getByRole("dialog", { name: /Messung/ });
  for (const [day, weight] of weights) {
    await page.getByRole("button", { name: /^(Neue Messung|Erste Messung eintragen)$/ }).click();
    await dialog.getByLabel("Datum").fill(day);
    await dialog.getByLabel("Gewicht in kg").fill(String(weight));
    await dialog.getByRole("button", { name: "Speichern" }).click();
    await dialog.waitFor({ state: "hidden" });
  }
}

const data = (buffer) => `data:image/png;base64,${buffer.toString("base64")}`;

async function shoot(browser, colorScheme) {
  const dark = colorScheme === "dark";
  const context = await browser.newContext({ baseURL: `http://localhost:${PORT}`, viewport: { width: 393, height: 852 }, colorScheme, deviceScaleFactor: 3, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(evening));
  // Die Leiste liegt über der Seite und stört auf den Bildern.
  const open = async (path, css = "") => {
    await page.goto(path, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: `nav[aria-label='Bereiche'], #bar { display: none !important } ${css}` });
    await page.waitForTimeout(500);
  };
  const screen = async () => data(await page.screenshot());
  /** Ein Teil der Seite ohne Hintergrund, damit er in jeder Kachel sitzt. */
  const part = async (locator) => {
    await locator.evaluate((element) => {
      for (let one = element; one; one = one.parentElement) one.style.cssText += ";background:none!important;box-shadow:none!important;border-radius:0!important";
    });
    await page.addStyleTag({ content: "header, body::before, body::after, main::before, main::after { display: none !important }" });
    return data(await locator.screenshot({ omitBackground: true, animations: "disabled" }));
  };

  await fill(page, `bilder-${colorScheme}@example.test`);
  const shots = {};
  // Platz für die runden Ecken des gezeichneten iPhones.
  const below = "main { padding-top: 24px !important }";
  await open("/", below);
  shots.today = await screen();
  await page.addStyleTag({ content: "section[aria-labelledby='erholung'] > :first-child, section[aria-labelledby='erholung'] > :nth-last-child(-n+2) { display: none !important }" });
  shots.recovery = await part(page.getByRole("region", { name: "Erholung" }));
  for (const [name, path] of [["morning", "/morgen"], ["evening", "/abend"]]) {
    await open(path);
    await page.locator("canvas[data-drawn]").first().waitFor();
    shots[name] = data(await page.locator("main [data-part]").first().screenshot({ omitBackground: true }));
  }
  await open("/tagebuch", below);
  await page.locator("canvas[data-drawn]").waitFor();
  shots.diary = await screen();
  await page.setViewportSize({ width: 640, height: 900 });
  await open("/tagebuch", "canvas { border-radius: 0 !important }");
  shots.drops = data(await page.locator("canvas[data-drawn]").screenshot());
  await page.setViewportSize({ width: 393, height: 852 });
  await open("/trends/schlaf", below);
  shots.sleep = await screen();
  await page.setViewportSize({ width: 900, height: 1200 });
  await open("/trends/schlaf", "section[aria-label='Deine Nächte'] > :first-child { grid-column: 1 / -1 } section[aria-label='Deine Nächte'] > :last-child { display: none !important }");
  shots.night = await part(page.getByRole("region", { name: "Deine Nächte" }));
  await page.setViewportSize({ width: 393, height: 852 });
  await open("/trends/gewicht", "#verlauf { scroll-margin-top: 56px !important }");
  await page.locator("#verlauf").evaluate((element) => element.scrollIntoView({ behavior: "instant" }));
  await page.waitForTimeout(400);
  shots.scale = await part(page.locator("#tape"));
  shots.line = await part(page.locator("#verlauf figure svg").first());
  await open("/eintragen/gewohnheiten", "main div[aria-hidden='true'], button[aria-haspopup='dialog'] { display: none !important }");
  shots.rings = await part(page.getByRole("img", { name: /^Dehnen, die letzten/ }).locator(".."));
  await open("/eintragen/ernaehrung", "[class*='glass'] [role='group'] { visibility: hidden !important }");
  await page.locator("canvas[data-drawn]").waitFor();
  shots.food = data(await page.locator("canvas[data-drawn]").locator("xpath=..").screenshot());
  // Ein Trainingstag und die Pause nach dem ersten Satz. Am schmalen Bild sitzt der Körper größer.
  const stage = page.locator("section[class*='stage']").first();
  await open("/eintragen/training?plan=gym&tag=1", "section[class*='stage'] > a, section[class*='stage'] > fieldset { display: none !important }");
  shots.body = await part(stage);
  await open("/eintragen/training/start?plan=gym&tag=1", "[class*='minor'], [class*='burning'], [class*='track'] { display: none !important }");
  for (const name of ["Los", "Früher fertig", "Pause beenden", "Früher fertig", "Pause beenden", "Satz geschafft"]) await page.getByRole("button", { name, exact: true }).click();
  await page.getByLabel("Gewicht", { exact: true }).fill("62,5");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  shots.rest = await part(stage);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open("/eintragen/atemuebung");
  await page.getByRole("button", { name: "Starten", exact: true }).click();
  shots.breath = await part(page.getByRole("timer", { name: "Restzeit" }).locator("xpath=ancestor::div[2]"));
  await context.close();
  return { dark, shots };
}

const FONT = `-apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
const mark = `<svg viewBox="0 0 64 42" width="230"><circle cx="21" cy="21" r="21" fill="#30b0c7"/><circle cx="43" cy="21" r="21" fill="#5856d6"/><path d="M32 3.100a21 21 0 0 1 0 35.800a21 21 0 0 1 0-35.800z" fill="#fff"/></svg>`;
const base = (dark) => `
  * { box-sizing: border-box; margin: 0 }
  body { width: 1800px; background: transparent; font-family: ${FONT}; -webkit-font-smoothing: antialiased;
    --label: ${dark ? "#fff" : "#000"}; --second: ${dark ? "#a1a1a8" : "#5c5c61"}; --card: ${dark ? "#000" : "#f2f2f7"}; --tile: ${dark ? "#1c1c1e" : "#fff"}; color: var(--label) }
  .all { position: relative; overflow: hidden; border-radius: 96px }`;

/** Ein iPhone als einfacher Rahmen, unten läuft es aus dem Bild. */
const phone = (url, width, style) => `<div class="phone" style="width:${width}px;${style}"><div><img src="${url}"></div></div>`;

const title = ({ dark, shots }) => `<style>${base(dark)}
  .all { height: 1740px; text-align: center; padding-top: 100px; background: ${dark
    ? "radial-gradient(900px 700px at 8% 78%, #2c2f8e88, transparent), radial-gradient(1000px 900px at 50% 70%, #0b6b5a66, transparent), radial-gradient(900px 700px at 94% 80%, #1d6f8a77, transparent), #000"
    : "radial-gradient(900px 760px at 6% 78%, #b9b8f7, transparent), radial-gradient(1000px 900px at 50% 72%, #b5ead9, transparent), radial-gradient(900px 760px at 96% 80%, #b9e4ef, transparent), #f2f2f7"} }
  h1 { margin-top: 48px; font-size: 176px; font-weight: 750; line-height: 1; letter-spacing: -0.045em }
  p { margin-top: 26px; font-size: 70px; color: var(--second); letter-spacing: -0.02em }
  .phone { position: absolute; padding: 13px; border-radius: 104px 104px 0 0; background: #1c1c1e; box-shadow: 0 0 0 2px ${dark ? "#4a4a50" : "#3a3a3e"}, 0 40px 120px ${dark ? "#000" : "#1b1b4a55"} }
  .phone div { overflow: hidden; height: 100%; background: var(--card); border-radius: 92px 92px 0 0 }
  .phone img { display: block; width: 100% }
  </style><div class="all">${mark}<h1>Health Tracker</h1><p>Zwei Uhren, eine App.</p>
  ${phone(shots.sleep, 548, "left:34px;top:810px;height:1000px")}
  ${phone(shots.diary, 548, "right:34px;top:810px;height:1000px")}
  ${phone(shots.today, 612, "left:594px;top:650px;height:1160px")}
  </div>`;

const icon = (path, color) => `<span class="icon" style="background:${color}"><svg viewBox="0 0 24 24" width="76" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg></span>`;
const features = ({ dark, shots }) => `<style>${base(dark)}
  .all { padding: 48px; background: var(--card) }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 36px }
  section { position: relative; overflow: hidden; height: 960px; padding: 68px; border-radius: 80px; background: var(--tile) }
  h2 { font-size: 70px; font-weight: 750; line-height: 1.08; letter-spacing: -0.035em }
  p { margin-top: 18px; font-size: 50px; line-height: 1.28; letter-spacing: -0.015em; color: var(--second); text-wrap: balance }
  section { display: flex; flex-direction: column }
  section > img { display: block; width: 100%; margin-top: 44px }
  .high { height: 1450px }
  .high > .scale { margin-bottom: -20px }
  .high.center > img { margin: auto 0 }
  .breath { height: auto; display: grid; grid-template-columns: 1fr 720px; align-items: center; padding: 40px 68px }
  .breath > img { margin: 0 }
  .day { height: auto; padding-bottom: 44px }
  .day div { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin: 48px -24px 0 }
  .day img, .diary > img { display: block; width: 100%; border-radius: 68px }
  .diary { height: auto; padding-bottom: 44px }
  .diary > img { border-radius: 92px; width: calc(100% + 48px); margin: 48px -24px 0 }
  .wide { grid-column: 1 / -1 }
  .night { height: auto; padding: 84px 0 40px; text-align: center; color: #fff; background: radial-gradient(1200px 900px at 50% 0, #3b409c, #1d1d57 55%, #0b0b28) }
  .night p { color: #cfd0f2 }
  .night > img { margin-top: 0 }
  .rings { height: auto; display: grid; grid-template-columns: 1fr 960px; align-items: center; padding: 20px 30px 20px 68px; background: radial-gradient(760px 700px at 1160px 50%, ${dark ? "#0c5a41" : "#a9e6d0"}, var(--tile)) }
  .rings > img { margin: 0 }
  .train { height: auto; padding-bottom: 60px; color: #fff; background: radial-gradient(1000px 900px at 24% 42%, #4a2442, #221a33 60%, #15111f) }
  .train p { color: #cfc8dd }
  .train div { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; align-items: center; margin: 48px -24px 0 }
  .train img { display: block; width: 100% }
  .steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px; margin-top: 64px }
  .icon { display: grid; place-items: center; width: 132px; height: 132px; margin-bottom: 34px; border-radius: 38px }
  h3 { font-size: 54px; font-weight: 700; letter-spacing: -0.03em }
  .steps p { margin-top: 8px; font-size: 46px }
  </style><div class="all"><div class="grid">
  <section class="wide day"><h2>Morgen und Abend</h2><p>Morgens geht die Sonne über deiner Nacht auf, abends sinkt sie über deinem Tag.</p><div><img src="${shots.morning}"><img src="${shots.evening}"></div></section>
  <section class="wide night"><h2>Schlaf</h2><p>Unter dem Mond taucht die Nacht ab, bis in den Tiefschlaf.</p><img src="${shots.night}"></section>
  <section class="high center"><h2>Erholung</h2><p>Gut, Normal oder Niedrig, immer mit dem Grund dazu</p><img src="${shots.recovery}"></section>
  <section class="high"><h2>Gewicht</h2><p>Vom Start bis zum Ziel, mit Prognose</p><img class="scale" src="${shots.scale}"><img src="${shots.line}"></section>
  <section class="wide train"><h2>Training</h2><p>Pläne für Gym und Zuhause. In der Pause steht dein letztes Gewicht schon da.</p><div><img src="${shots.body}"><img src="${shots.rest}"></div></section>
  <section class="wide rings"><div><h2>Gewohnheiten</h2><p>Jeder Haken ist ein Stück, jede Woche ein Ring</p></div><img src="${shots.rings}"></section>
  <section class="wide diary"><h2>Tagebuch</h2><p>Jeder Eintrag ist ein Tropfen: Farbe für Stimmung, Größe für Energie, Wellen für Stress.</p><img src="${shots.drops}"></section>
  <section class="wide diary"><h2>Ernährung</h2><p>Was du isst und trinkst, füllt die Scheibe deines Tages.</p><img src="${shots.food}"></section>
  <section class="wide breath"><div><h2>Atemübung</h2><p>Ruhige Minuten, die danach im Tagebuch stehen</p></div><img src="${shots.breath}"></section>
  <section class="wide" style="height:auto"><h2>Kommt von selbst</h2><div class="steps">
    <div>${icon("M8 7V4.500A1.500 1.500 0 0 1 9.500 3h5A1.500 1.500 0 0 1 16 4.500V7M8 17v2.500A1.500 1.500 0 0 0 9.500 21h5a1.500 1.500 0 0 0 1.500-1.500V17M8.500 7h7A2.500 2.500 0 0 1 18 9.500v5a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 6 14.500v-5A2.500 2.500 0 0 1 8.500 7zM12 10v2.200l1.500 1", "#1b7d92")}<h3>Uhr misst</h3><p>Tag und Nacht</p></div>
    <div>${icon("M12 20V4M5.500 10.500L12 4l6.500 6.500", "#a044b8")}<h3>iPhone sendet</h3><p>beim Öffnen einer App</p></div>
    <div>${icon("M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300L19 19M5 19l1.700-1.700M17.300 6.700L19 5", "#5856d6")}<h3>App erklärt</h3><p>mit deinem eigenen Schnitt</p></div>
  </div></section></div></div>`;

/** Chromium schreibt WebP selbst, dafür braucht es keine Bibliothek. */
async function save(browser, html, name) {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
  await page.setContent(html, { waitUntil: "load" });
  const png = data(await page.locator(".all").screenshot({ omitBackground: true }));
  const webp = await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.86).split(",")[1];
  }, png);
  writeFileSync(new URL(`${name}.webp`, import.meta.url), Buffer.from(webp, "base64"));
  await page.close();
}

try {
  await Promise.all([ready(`http://localhost:${AUTH}/auth/v1/bereit`), ready(`http://localhost:${PORT}/anmelden`)]);
  const browser = await chromium.launch();
  await Promise.all(["light", "dark"].map(async (scheme) => {
    const theme = await shoot(browser, scheme);
    const mode = theme.dark ? "dunkel" : "hell";
    await save(browser, title(theme), `titel-${mode}`);
    await save(browser, features(theme), `funktionen-${mode}`);
  }));
  await browser.close();
  console.log("4 Bilder geschrieben.");
} finally {
  servers.forEach((server) => server.kill());
}
