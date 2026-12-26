import { type Locator, type Page, expect, test } from "@playwright/test";
import { expectReadable, signIn } from "../support/konto";

// Alle Produkte sind erfunden und stehen im Nachbau in tests/support/anmeldung-server.mjs.
const PATH = "/eintragen/ernaehrung";
const FULL = "2001234567893";
const GAPS = "2009876543213";
const UNKNOWN = "2005550001116";
const BROKEN = "2005550002229";
const BUSY = "2005550003332";
const HTML = "2005550004445";

/** Die größte Schrift aus den Bedienungshilfen des iPhones macht aus 16 Punkten 51. */
const LARGEST = "html { font-size: 51px !important; }";

/** Mit `ask` wartet die Kamera auf die Erlaubnis, bis der Test sie über allow() gibt. */
type Camera = { code?: string; error?: string; ask?: boolean };
type Spy = { tracks: MediaStreamTrack[]; constraints?: MediaStreamConstraints; waiting: (() => void)[] };
const waiting = (page: Page) => page.evaluate(() => (window as unknown as { kamera: Spy }).kamera.waiting.length);
const allow = (page: Page, index: number) => page.evaluate((i) => (window as unknown as { kamera: Spy }).kamera.waiting[i]!(), index);
const spy = (page: Page) => page.evaluate(() => {
  const { tracks, constraints } = (window as unknown as { kamera: Spy }).kamera;
  return { states: tracks.map(({ readyState }) => readyState), constraints };
});

/** Ersetzt die Kamera durch ein Bild mit gezeichnetem EAN-13. Ohne `code` bleibt das Bild leer, mit `error` lehnt sie ab. */
async function fakeCamera(page: Page, camera: Camera) {
  await page.addInitScript(({ code, error, ask }: Camera) => {
    const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
    const R = L.map((pattern) => pattern.replace(/./g, (bit) => (bit === "0" ? "1" : "0")));
    const G = R.map((pattern) => [...pattern].reverse().join(""));
    const parity = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
    const bars = (digits: number[]) => {
      let bits = "101";
      for (let i = 1; i < 7; i++) bits += (parity[digits[0]!]![i - 1] === "L" ? L : G)[digits[i]!];
      bits += "01010";
      for (let i = 7; i < 13; i++) bits += R[digits[i]!];
      return `${bits}101`;
    };
    const kamera: Spy = { tracks: [], waiting: [] };
    (window as unknown as { kamera: Spy }).kamera = kamera;
    const getUserMedia = async (constraints?: MediaStreamConstraints) => {
      kamera.constraints = constraints;
      if (error) throw new DOMException("Nachgebildet", error);
      if (ask) await new Promise<void>((resolve) => kamera.waiting.push(resolve));
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const context = canvas.getContext("2d")!;
      const draw = () => {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, 640, 480);
        if (!code) return;
        context.fillStyle = "#000000";
        const bits = bars([...code].map(Number));
        for (let i = 0; i < bits.length; i++) if (bits[i] === "1") context.fillRect(130 + i * 4, 140, 4, 200);
      };
      draw();
      setInterval(draw, 100);
      const stream = canvas.captureStream(10);
      kamera.tracks.push(...stream.getTracks());
      return stream;
    };
    // Nicht an `navigator.mediaDevices` hängen: WebKit unter Linux räumt das Objekt zwischendurch weg, dann antwortet wieder die echte Kamera.
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia } });
  }, camera);
}

const main = (page: Page) => page.getByRole("main");
/** WebKit für Windows hat in Playwright weder MediaStream noch canvas.captureStream. Den echten Scan prüft das iPhone. */
const NO_STREAM = "WebKit in Playwright unter Windows kann keine Kamera nachbilden";
const field = (page: Page) => page.getByLabel("Nummer unter dem Barcode");
const results = (page: Page) => page.getByRole("region", { name: "Nährwerte" });
const value = (page: Page, name: string) => results(page).getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
const scan = (page: Page) => page.getByRole("button", { name: "Barcode scannen" });
const video = (page: Page) => page.getByLabel("Kamerabild");

async function open(page: Page) {
  await signIn(page);
  await page.goto(PATH);
  await expect(page.getByRole("heading", { level: 1, name: "Ernährung" })).toBeVisible();
}

async function search(page: Page, code: string) {
  await field(page).fill(code);
  await field(page).press("Enter");
}

test("braucht eine Anmeldung", async ({ request }) => {
  expect((await request.get(PATH)).url()).toMatch(/\/anmelden$/);
});

test("Nummer eintippen zeigt Name, Marke und Nährwerte je 100 g", async ({ page }) => {
  await open(page);
  await expect(results(page).getByRole("heading", { name: "Noch kein Produkt" })).toBeVisible();
  await expect(field(page)).toHaveAttribute("inputmode", "numeric");
  await search(page, "200 1234 567893");
  await expect(results(page).getByRole("heading", { level: 3, name: "Haferkekse" })).toBeVisible();
  await expect(main(page).getByRole("status").filter({ hasText: "Gefunden: Haferkekse" })).toBeAttached();
  await expect(results(page).getByText("Musterbäckerei")).toBeVisible();
  await expect(results(page).getByText(`Nummer ${FULL}, Angaben je 100 g`)).toBeVisible();
  for (const [name, text] of [["Energie", "452 kcal"], ["Fett", "18,5 g"], ["davon gesättigte Fettsäuren", "7,2 g"], ["Kohlenhydrate", "62 g"], ["davon Zucker", "21,4 g"], ["Ballaststoffe", "5,1 g"], ["Eiweiß", "7,9 g"], ["Salz", "0,62 g"]]) {
    await expect(value(page, name!), name).toContainText(text!);
  }
  await expect(results(page).getByRole("link", { name: "Open Food Facts" })).toHaveAttribute("href", "https://world.openfoodfacts.org");
  await expect(results(page).getByRole("link", { name: "ODbL" })).toHaveAttribute("href", "https://opendatacommons.org/licenses/odbl/1-0/");
  await expect(results(page)).toContainText("Freiwillige pflegen sie, Fehler sind möglich.");
});

test("falsche Prüfziffer: Hinweis am Feld, keine Abfrage", async ({ page }) => {
  await open(page);
  const actions: string[] = [];
  page.on("request", (request) => request.method() === "POST" && actions.push(request.url()));
  await search(page, "2001234567894");
  await expect(main(page).getByRole("alert")).toContainText("Die Prüfziffer stimmt nicht");
  await expect(field(page)).toHaveAttribute("aria-invalid", "true");
  await expect(results(page).getByRole("heading", { name: "Noch kein Produkt" })).toBeVisible();
  expect(actions).toEqual([]);
  await search(page, FULL);
  await expect(results(page).getByRole("heading", { level: 3, name: "Haferkekse" })).toBeVisible();
  await expect(field(page)).not.toHaveAttribute("aria-invalid");
  await search(page, "2001234");
  await expect(main(page).getByRole("alert")).toContainText("8, 12, 13 oder 14 Ziffern");
  await expect(results(page).getByRole("heading", { level: 3, name: "Haferkekse" })).toBeHidden();
});

test("unbekanntes Produkt", async ({ page }) => {
  await open(page);
  await search(page, UNKNOWN);
  await expect(results(page).getByRole("status")).toContainText("kennt Open Food Facts kein Produkt");
});

test("Störung und zu viele Abfragen", async ({ page }) => {
  await open(page);
  await search(page, BROKEN);
  await expect(results(page).getByRole("alert")).toContainText("Open Food Facts antwortet gerade nicht");
  await search(page, BUSY);
  await expect(results(page).getByRole("status")).toContainText("zu viele Abfragen");
});

test("fehlende und unmögliche Werte stehen als „keine Angabe“ da, nie als 0", async ({ page }) => {
  await open(page);
  await search(page, GAPS);
  await expect(results(page).getByRole("heading", { level: 3, name: "Apfelschorle" })).toBeVisible();
  await expect(results(page).getByText("Marke: keine Angabe")).toBeVisible();
  await expect(results(page).getByText(`Nummer ${GAPS}, Angaben je 100 ml`)).toBeVisible();
  await expect(value(page, "Energie")).toContainText("24 kcal");
  for (const name of ["Fett", "davon gesättigte Fettsäuren", "Kohlenhydrate", "davon Zucker", "Ballaststoffe", "Eiweiß", "Salz"]) {
    await expect(value(page, name), name).toContainText("keine Angabe");
  }
  await expect(results(page).getByRole("list")).not.toContainText(/\b0 g/);
});

test("HTML im Namen bleibt bloßer Text", async ({ page }) => {
  let dialogs = 0;
  page.on("dialog", (dialog) => {
    dialogs++;
    void dialog.dismiss();
  });
  await open(page);
  await search(page, HTML);
  await expect(results(page).getByRole("heading", { level: 3 })).toHaveText("<img src=x onerror=alert(1)>Kekse");
  await expect(results(page).getByText("<b>Marke</b>")).toBeVisible();
  await expect(page.getByRole("main").locator("img, b")).toHaveCount(0);
  expect(dialogs).toBe(0);
});

for (const [error, message] of [["NotAllowedError", "Die Kamera ist nicht erlaubt"], ["NotFoundError", "Keine Kamera gefunden"]] as const) {
  test(`Kamera ${error}: verständliche Meldung, das Feld bleibt`, async ({ page }) => {
    await fakeCamera(page, { error });
    await open(page);
    await scan(page).click();
    await expect(main(page).getByRole("status").filter({ hasText: message })).toBeVisible();
    await expect(video(page)).toBeHidden();
    await expect(scan(page)).toBeVisible();
    await search(page, FULL);
    await expect(results(page).getByRole("heading", { level: 3, name: "Haferkekse" })).toBeVisible();
  });
}

test("Scan mit nachgebildeter Kamera, danach ist sie aus, und nichts geht an fremde Adressen", async ({ page, baseURL, browserName }) => {
  test.skip(browserName === "webkit", NO_STREAM);
  const requested: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => requested.push(request.url()));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await fakeCamera(page, { code: FULL });
  await open(page);
  await expect(page.getByText("Bilder der Kamera verlassen dein Gerät nie.", { exact: false })).toBeVisible();
  await scan(page).click();
  await expect(results(page).getByRole("heading", { level: 3, name: "Haferkekse" })).toBeVisible({ timeout: 15_000 });
  await expect(field(page)).toHaveValue(FULL);
  await expect(video(page)).toBeHidden();
  const { states, constraints } = await spy(page);
  expect(states).toEqual(["ended"]);
  expect(constraints).toEqual({ video: { facingMode: "environment" }, audio: false });
  expect(requested.some((url) => url === `${baseURL}/zxing/zxing_reader.wasm`)).toBe(true);
  expect(requested.filter((url) => !url.startsWith(`${baseURL}/`) && !url.startsWith("data:") && !url.startsWith("blob:"))).toEqual([]);
  expect(errors).toEqual([]);
});

test("Abbrechen schaltet die Kamera aus", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", NO_STREAM);
  await fakeCamera(page, {});
  await open(page);
  await scan(page).click();
  await expect(video(page)).toBeVisible();
  await expect.poll(async () => (await spy(page)).states).toEqual(["live"]);
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(video(page)).toBeHidden();
  expect((await spy(page)).states).toEqual(["ended"]);
  await expect(scan(page)).toBeFocused();
});

test("kommt die Erlaubnis erst nach dem Abbrechen, geht die Kamera sofort wieder aus", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", NO_STREAM);
  await fakeCamera(page, { ask: true });
  await open(page);
  await scan(page).click();
  await expect.poll(() => waiting(page)).toBe(1);
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await scan(page).click();
  await expect.poll(() => waiting(page)).toBe(2);
  // Die zweite Erlaubnis kommt zuerst. Die verspätete erste darf ihr das Bild nicht wegnehmen.
  await allow(page, 1);
  await expect.poll(async () => (await spy(page)).states).toEqual(["live"]);
  await expect.poll(() => video(page).evaluate((element: HTMLVideoElement) => element.srcObject !== null)).toBe(true);
  await allow(page, 0);
  await expect.poll(async () => (await spy(page)).states).toEqual(["live", "ended"]);
  expect(await video(page).evaluate((element: HTMLVideoElement) => element.srcObject !== null)).toBe(true);
});

test("nach einem Ladefehler klappt der nächste Versuch ohne neues Laden der Seite", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", NO_STREAM);
  await fakeCamera(page, { code: FULL });
  await open(page);
  await page.route("**/zxing/zxing_reader.wasm", (route) => route.abort());
  await scan(page).click();
  await expect(main(page).getByRole("alert")).toContainText("Scannen klappt gerade nicht");
  await page.unroute("**/zxing/zxing_reader.wasm");
  await scan(page).click();
  await expect(results(page).getByRole("heading", { level: 3, name: "Haferkekse" })).toBeVisible({ timeout: 15_000 });
});

test("beim Verlassen der Seite geht die Kamera aus", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", NO_STREAM);
  await fakeCamera(page, {});
  await open(page);
  await scan(page).click();
  await expect.poll(async () => (await spy(page)).states).toEqual(["live"]);
  await page.getByRole("link", { name: "Zurück zu Eintragen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Eintragen" })).toBeVisible();
  expect((await spy(page)).states).toEqual(["ended"]);
});

test("geht die App in den Hintergrund, geht die Kamera aus", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", NO_STREAM);
  await fakeCamera(page, {});
  await open(page);
  await scan(page).click();
  await expect.poll(async () => (await spy(page)).states).toEqual(["live"]);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(main(page).getByRole("status").filter({ hasText: "im Hintergrund" })).toBeVisible();
  expect((await spy(page)).states).toEqual(["ended"]);
  await expect(video(page)).toBeHidden();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`gut lesbar und bei größter Schrift ohne Überlauf: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page);
    await search(page, "123");
    await expect(main(page).getByRole("alert")).toBeVisible();
    await expectReadable(page, 8);
    await search(page, GAPS);
    await expect(results(page).getByRole("heading", { level: 3, name: "Apfelschorle" })).toBeVisible();
    await expectReadable(page, 20);
    await page.addStyleTag({ content: LARGEST });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("Tippflächen sind groß genug", async ({ page, isMobile }) => {
  test.skip(!isMobile, "gilt für Finger");
  await open(page);
  for (const target of [scan(page), field(page), page.getByRole("button", { name: "Suchen" })]) {
    const box = (await target.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

// Eigene Produkte. Alle erfunden, jedes Konto ist neu und leer.

const own = (page: Page) => page.getByRole("region", { name: "Eigene Produkte" });
const input = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const save = (page: Page) => page.getByRole("button", { name: /^(Speichern|Änderungen speichern)$/ });

async function create(page: Page, values: Record<string, string>) {
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Produkt anlegen" })).toBeVisible();
  for (const [label, text] of Object.entries(values)) await input(page, label).fill(text);
  await save(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ernährung" })).toBeVisible();
}

test("unbekannte Nummer selbst anlegen, danach findet der Scan das eigene Produkt", async ({ page }) => {
  const addresses: string[] = [];
  page.on("request", (request) => addresses.push(request.url()));
  await open(page);
  await search(page, UNKNOWN);
  await expect(results(page).getByRole("status")).toContainText("kennt Open Food Facts kein Produkt");
  await results(page).getByRole("link", { name: "Selbst anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Produkt anlegen" })).toBeVisible();
  expect(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash).toBe(`${PATH}/produkt`);
  await expect(input(page, "Nummer unter dem Barcode")).toHaveValue(UNKNOWN);
  await expect(input(page, "Fett in g")).toHaveAttribute("inputmode", "decimal");
  await input(page, "Name").fill("Dinkelbrot");
  await input(page, "Marke").fill("Backstube Muster");
  await input(page, "Energie in kcal").fill("245");
  await input(page, "Kohlenhydrate in g").fill("45,5");
  await input(page, "davon Zucker in g").fill("2.25");
  await save(page).click();

  await expect(own(page).getByRole("link", { name: "Dinkelbrot" })).toContainText("Backstube Muster, 245 kcal je 100 g");
  await search(page, UNKNOWN);
  await expect(results(page).getByRole("heading", { level: 3, name: "Dinkelbrot" })).toBeVisible();
  await expect(results(page).getByText(`Nummer ${UNKNOWN}, Angaben je 100 g`)).toBeVisible();
  for (const [name, text] of [["Energie", "245 kcal"], ["Kohlenhydrate", "45,5 g"], ["davon Zucker", "2,25 g"], ["Fett", "keine Angabe"], ["Salz", "keine Angabe"]]) {
    await expect(value(page, name!), name).toContainText(text!);
  }
  await expect(results(page)).toContainText("Von dir angelegt.");
  await expect(results(page).getByRole("link", { name: "Open Food Facts" })).toHaveCount(0);
  expect(addresses.filter((url) => url.includes(UNKNOWN))).toEqual([]);
});

test("Produkt ohne Nummer anlegen, ändern und löschen, doppeltes Tippen legt nichts doppelt an", async ({ page }) => {
  await open(page);
  await expect(own(page).getByRole("heading", { name: "Noch keine eigenen Produkte" })).toBeVisible();
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  await expect(input(page, "Nummer unter dem Barcode")).toHaveValue("");
  await input(page, "Name").fill("Apfel vom Markt");
  await page.getByLabel("je 100 ml").check();
  await page.getByLabel("je 100 g").check();
  await input(page, "Energie in kcal").fill("52");
  await save(page).dblclick();
  await expect(own(page).getByRole("listitem")).toHaveCount(1);
  await expect(own(page).getByRole("link", { name: "Apfel vom Markt" })).toContainText("52 kcal je 100 g");

  await own(page).getByRole("link", { name: "Apfel vom Markt" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Produkt ändern" })).toBeVisible();
  await expect(input(page, "Energie in kcal")).toHaveValue("52");
  await input(page, "Name").fill("Apfel");
  await input(page, "Energie in kcal").fill("");
  await page.getByLabel("je 100 ml").check();
  await save(page).click();
  await expect(own(page).getByRole("link", { name: "Apfel" })).toBeVisible();
  await expect(own(page).getByRole("link", { name: "Apfel" })).not.toContainText("kcal");

  await own(page).getByRole("link", { name: "Apfel" }).click();
  await expect(page.getByLabel("je 100 ml")).toBeChecked();
  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.getByRole("button", { name: "Produkt löschen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Produkt ändern" })).toBeVisible();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("„Apfel“ löschen? Das lässt sich nicht rückgängig machen.");
    void dialog.accept();
  });
  await page.getByRole("button", { name: "Produkt löschen" }).click();
  await expect(own(page).getByRole("heading", { name: "Noch keine eigenen Produkte" })).toBeVisible();
});

test("falsche Eingaben: Meldung am Feld, nichts wird gesendet", async ({ page }) => {
  await open(page);
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  const actions: string[] = [];
  page.on("request", (request) => request.method() === "POST" && actions.push(request.url()));
  await save(page).click();
  await expect(input(page, "Name")).toBeFocused();
  await expect(input(page, "Name")).toHaveAccessibleDescription("Gib einen Namen ein.");
  await input(page, "Name").fill("Müsli");
  for (const [label, text] of [["Nummer unter dem Barcode", "2001234567894"], ["Energie in kcal", "1e3"], ["Fett in g", "2"], ["davon gesättigte Fettsäuren in g", "3"], ["Salz in g", "1.234,5"]]) {
    await input(page, label!).fill(text!);
  }
  await save(page).click();
  await expect(input(page, "Nummer unter dem Barcode")).toBeFocused();
  await expect(input(page, "Nummer unter dem Barcode")).toHaveAccessibleDescription(/Prüfziffer stimmt nicht/);
  await expect(input(page, "Energie in kcal")).toHaveAccessibleDescription("Gib eine Zahl von 0 bis 900 ein.");
  await expect(input(page, "davon gesättigte Fettsäuren in g")).toHaveAccessibleDescription("Kann nicht mehr sein als Fett.");
  await expect(input(page, "Salz in g")).toHaveAccessibleDescription("Gib eine Zahl von 0 bis 100 ein.");
  await expect(input(page, "Name")).not.toHaveAttribute("aria-invalid");
  expect(actions).toEqual([]);
});

test("ohne Internet bleiben die Eingaben stehen", async ({ page, context }) => {
  await open(page);
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  await input(page, "Name").fill("Haferflocken");
  await context.setOffline(true);
  await save(page).click();
  await expect(main(page).getByRole("alert")).toHaveText(/^Keine Verbindung/);
  await expect(input(page, "Name")).toHaveValue("Haferflocken");
  await context.setOffline(false);
  await save(page).click();
  await expect(own(page).getByRole("link", { name: "Haferflocken" })).toBeVisible();
  await expect(own(page).getByRole("listitem")).toHaveCount(1);
});

test("zu einer Nummer gibt es nur ein eigenes Produkt", async ({ page }) => {
  await open(page);
  await create(page, { Name: "Dinkelbrot", "Nummer unter dem Barcode": UNKNOWN });
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  await input(page, "Name").fill("Roggenbrot");
  await input(page, "Nummer unter dem Barcode").fill(` ${UNKNOWN.slice(0, 3)} ${UNKNOWN.slice(3)} `);
  await save(page).click();
  await expect(input(page, "Nummer unter dem Barcode")).toHaveAccessibleDescription(/Zu dieser Nummer hast du schon ein eigenes Produkt.$/);
  await expect(input(page, "Nummer unter dem Barcode")).toBeFocused();
  await input(page, "Nummer unter dem Barcode").fill("");
  await save(page).click();
  await expect(own(page).getByRole("listitem")).toHaveCount(2);
});

test("das zweite Konto sieht keine fremden Produkte", async ({ page, browser, baseURL }) => {
  await open(page);
  await create(page, { Name: "Dinkelbrot", "Nummer unter dem Barcode": UNKNOWN });
  await own(page).getByRole("link", { name: "Dinkelbrot" }).click();
  const address = page.url();

  const other = await (await browser.newContext({ baseURL })).newPage();
  await open(other);
  await expect(own(other).getByRole("heading", { name: "Noch keine eigenen Produkte" })).toBeVisible();
  await search(other, UNKNOWN);
  await expect(results(other).getByRole("status")).toContainText("kennt Open Food Facts kein Produkt");
  await other.goto(address);
  await expect(other.getByRole("heading", { level: 1, name: "Produkt ändern" })).toBeHidden();
  await expect(other.getByText("Dinkelbrot")).toHaveCount(0);
  await other.context().close();
});

test("ohne Anmeldung keine Seite für eigene Produkte", async ({ request }) => {
  expect((await request.get(`${PATH}/produkt`)).url()).toMatch(/\/anmelden$/);
  expect((await request.get(`${PATH}/produkt/00000000-0000-4000-8000-0000000000f0`)).url()).toMatch(/\/anmelden$/);
});

test("Lizenzen des Barcode-Lesers sind erreichbar", async ({ page }) => {
  await open(page);
  const link = page.getByRole("region", { name: "Produkt suchen" }).getByRole("link", { name: "Lizenzen des Barcode-Lesers" });
  const answer = await page.request.get((await link.getAttribute("href"))!);
  expect(answer.ok()).toBe(true);
  const text = await answer.text();
  for (const part of ["zxing-wasm", "MIT License", "zxing-cpp", "Apache License", "Version 2.0, January 2004", "END OF TERMS AND CONDITIONS"]) expect(text).toContain(part);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`eigene Produkte gut lesbar und bei größter Schrift ohne Überlauf: ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page);
    await expectReadable(page, 8);
    await page.goto(PATH);
    await search(page, UNKNOWN);
    await expect(results(page).getByRole("link", { name: "Selbst anlegen" })).toBeVisible();
    await expectReadable(page, 8);
    await page.goto(PATH);
    await create(page, { Name: "Ein sehr langer Produktname für ein selbst gemachtes Vollkornbrot", Marke: "Backstube Muster", "Energie in kcal": "245" });
    await expectReadable(page, 8);
    await page.goto(`${PATH}/produkt`);
    await input(page, "Energie in kcal").fill("1e3");
    await save(page).click();
    await expect(input(page, "Name")).toBeFocused();
    await expectReadable(page, 20);
    await page.addStyleTag({ content: LARGEST });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("Tippflächen für eigene Produkte sind groß genug", async ({ page, isMobile }) => {
  test.skip(!isMobile, "gilt für Finger");
  await open(page);
  await search(page, UNKNOWN);
  await expect(results(page).getByRole("link", { name: "Selbst anlegen" })).toBeVisible();
  const expectLarge = async (target: Locator) => {
    const box = (await target.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  };
  await expectLarge(results(page).getByRole("link", { name: "Selbst anlegen" }));
  await expectLarge(own(page).getByRole("link", { name: "Produkt anlegen" }));
  await own(page).getByRole("link", { name: "Produkt anlegen" }).click();
  for (const target of [input(page, "Name"), input(page, "Salz in g"), page.locator("label").filter({ hasText: "je 100 ml" }), save(page)]) await expectLarge(target);
});
