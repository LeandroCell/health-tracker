import { type IncomingMessage, type Server, type ServerResponse, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { lookUp } from "../../ernaehrung/aktionen";
import { parseBarcode } from "../../ernaehrung/barcode";
import { toFood } from "../../ernaehrung/naehrwerte";
import { fetchBrands, fetchFood } from "../../ernaehrung/open-food-facts";

// Erfundene Produkte mit Nummern aus dem Bereich 200, den der Handel nur intern vergibt.
const CODE = "2001234567893";

const session = vi.hoisted(() => ({ signedIn: true }));
vi.mock("../../konto/sitzung", () => ({
  requirePerson: async () => {
    if (!session.signedIn) throw new Error("NEXT_REDIRECT");
    return { id: "00000000-0000-4000-8000-00000000000a", email: "a@example.test" };
  },
  // Keine eigenen Produkte. Den eigenen Bestand prüft eigene-aktionen.test.ts.
  getAuthClient: async () => ({ from: () => ({ select: () => ({ order: () => ({ order: async () => ({ data: [], error: null }) }) }) }) }),
}));

const nutrients = {
  "energy-kcal": { value: 452, unit: "kcal" },
  "energy-kj": { value: 1891, unit: "kJ" },
  energy: { value: 1891, unit: "kJ" },
  fat: { value: 18.5, unit: "g" },
  "saturated-fat": { value: 7.2, unit: "g" },
  carbohydrates: { value: 62, unit: "g" },
  sugars: { value: 21.4, unit: "g" },
  fiber: { value: 5.1, unit: "g" },
  proteins: { value: 7.9, unit: "g" },
  salt: { value: 0.62, unit: "g" },
};
const product = (set: object = {}, more: object = {}) => ({
  product_name: "Haferkekse",
  brands: "Musterbäckerei",
  nutrition: { aggregated_set: { preparation: "as_sold", per: "100g", nutrients, ...set } },
  ...more,
});
const only = (list: object) => product({ nutrients: list });

// Barcode

test.each([
  ["EAN-13", "2001234567893", "2001234567893"],
  ["mit Leerzeichen und Bindestrichen", " 200-1234 567893 ", "2001234567893"],
  ["EAN-8", "20012342", "20012342"],
  ["UPC-A wird zu EAN-13", "012345678905", "0012345678905"],
  ["GTIN-14 mit führender 0 wird zu EAN-13", "02001234567893", "2001234567893"],
  ["GTIN-14", "12001234567890", "12001234567890"],
])("Barcode %s", (_name, input, code) => {
  expect(parseBarcode(input)).toEqual({ code });
});

test.each([
  ["falsche Prüfziffer", "2001234567894", "Prüfziffer"],
  ["falsche Prüfziffer bei EAN-8", "20012343", "Prüfziffer"],
  ["leer", "  ", "Tipp die Nummer"],
  ["7 Ziffern", "2001234", "8, 12, 13 oder 14 Ziffern"],
  ["9 Ziffern", "200123456", "8, 12, 13 oder 14 Ziffern"],
  ["15 Ziffern", "200123456789012", "8, 12, 13 oder 14 Ziffern"],
  ["sehr lang", "1".repeat(10_000), "8, 12, 13 oder 14 Ziffern"],
  ["Buchstaben", "200123456789X", "nur Ziffern"],
  ["Pfad", "../2001234567893", "nur Ziffern"],
  ["breite Ziffern", "２００１２３４５６７８９３", "nur Ziffern"],
  ["Komma", "2001234,567893", "nur Ziffern"],
])("Barcode abgelehnt: %s", (_name, input, message) => {
  const result = parseBarcode(input);
  expect(result).toHaveProperty("error");
  expect((result as { error: string }).error).toContain(message);
});

test("Barcode, der kein Text ist, wird abgelehnt", () => {
  expect(parseBarcode(2001234567893 as unknown as string)).toHaveProperty("error");
  expect(parseBarcode(null as unknown as string)).toHaveProperty("error");
});

// Nährwerte

test("übernimmt ein vollständiges Produkt", () => {
  expect(toFood(CODE, product())).toEqual({
    code: CODE,
    name: "Haferkekse",
    brand: "Musterbäckerei",
    basis: "je 100 g",
    nutrients: { kcal: 452, fat: 18.5, saturatedFat: 7.2, carbohydrates: 62, sugars: 21.4, fiber: 5.1, protein: 7.9, salt: 0.62 },
  });
});

test.each([
  ["100ml", "as_sold", "je 100 ml"],
  ["100g", "prepared", "je 100 g, zubereitet"],
  [undefined, undefined, "je 100 g oder ml"],
  ["100 g", "as_sold", "je 100 g oder ml"],
  [100, "as_sold", "je 100 g oder ml"],
])("Bezugsmenge %s %s heißt „%s“", (per, preparation, basis) => {
  expect(toFood(CODE, product({ per, preparation })).basis).toBe(basis);
});

test("Werte je Portion passen nicht zu 100 g und werden nicht gezeigt", () => {
  const food = toFood(CODE, product({ per: "serving" }));
  expect(food.basis).toBe("je 100 g oder ml");
  expect(Object.values(food.nutrients).every((value) => value === null)).toBe(true);
});

test("fehlende Werte bleiben leer und werden nie 0, eine echte 0 bleibt 0", () => {
  const food = toFood(CODE, only({ fat: { value: 0, unit: "g" }, salt: { value: 0.01 } }));
  expect(food.nutrients).toEqual({ kcal: null, fat: 0, saturatedFat: null, carbohydrates: null, sugars: null, fiber: null, protein: null, salt: 0.01 });
});

test("ohne kcal wird die Energie aus kJ gerechnet", () => {
  expect(toFood(CODE, only({ "energy-kj": { value: 1000, unit: "kJ" } })).nutrients.kcal).toBeCloseTo(239.01, 2);
  expect(toFood(CODE, only({ energy: { value: 418.4, unit: "kJ" } })).nutrients.kcal).toBeCloseTo(100, 5);
});

test.each([
  ["Text statt Zahl", { fat: { value: "12" } }, "fat"],
  ["Zahl ohne Hülle", { fat: 12 }, "fat"],
  ["Liste", { fat: [12] }, "fat"],
  ["null", { fat: { value: null } }, "fat"],
  ["negativ", { proteins: { value: -1 } }, "protein"],
  ["über 100 g", { fat: { value: 300 } }, "fat"],
  ["Salz über 100 g", { salt: { value: 100.5 } }, "salt"],
  ["über 900 kcal", { "energy-kcal": { value: 901 } }, "kcal"],
  ["über 900 kcal aus kJ", { "energy-kj": { value: 3800 } }, "kcal"],
  ["falsche Einheit", { fat: { value: 12, unit: "mg" } }, "fat"],
  ["Einheit kein Text", { fat: { value: 12, unit: 5 } }, "fat"],
  ["kJ als kcal", { "energy-kcal": { value: 500, unit: "kJ" } }, "kcal"],
])("unmöglicher Wert wird leer: %s", (_name, list, key) => {
  expect(toFood(CODE, only(list)).nutrients[key as "fat"]).toBeNull();
});

test("Zucker über den Kohlenhydraten: beide Werte sind unsicher und werden leer", () => {
  const food = toFood(CODE, only({ carbohydrates: { value: 10 }, sugars: { value: 12 }, fat: { value: 5 } }));
  expect(food.nutrients).toMatchObject({ carbohydrates: null, sugars: null, fat: 5 });
});

test("gesättigte Fette über dem Fett: beide Werte werden leer", () => {
  const food = toFood(CODE, only({ fat: { value: 3 }, "saturated-fat": { value: 4 }, proteins: { value: 2 } }));
  expect(food.nutrients).toMatchObject({ fat: null, saturatedFat: null, protein: 2 });
});

test("aus Zutaten geschätzte Werte und Grenzen wie „<0,5“ sind keine Angabe", () => {
  const food = toFood(CODE, only({
    carbohydrates: { value: 5, unit: "g", source: "packaging" },
    sugars: { value: 6.2, unit: "g", source: "estimate", modifier: "~" },
    fiber: { value: 0, unit: "g", source: "estimate", modifier: "~" },
    fat: { value: 0.5, unit: "g", source: "packaging", modifier: "<" },
    proteins: { value: 20, unit: "g", source: "packaging", modifier: ">" },
    salt: { value: 1.25, unit: "g", source: "packaging", modifier: "~" },
  }));
  expect(food.nutrients).toEqual({ kcal: null, fat: null, saturatedFat: null, carbohydrates: 5, sugars: null, fiber: null, protein: null, salt: 1.25 });
});

test("Teilwert gleich dem Ganzen ist möglich", () => {
  expect(toFood(CODE, only({ carbohydrates: { value: 99.9 }, sugars: { value: 99.9 } })).nutrients).toMatchObject({ carbohydrates: 99.9, sugars: 99.9 });
});

test.each([
  ["nichts", undefined],
  ["Text", "Haferkekse"],
  ["Liste", [product()]],
  ["Nährwerte als Text", { product_name: "A", nutrition: "viel" }],
  ["Satz als Liste", { product_name: "A", nutrition: { aggregated_set: [] } }],
  ["Nährwerte als Liste", { product_name: "A", nutrition: { aggregated_set: { per: "100g", nutrients: [1, 2] } } }],
])("kaputte Antwort ohne Absturz: %s", (_name, answer) => {
  const food = toFood(CODE, answer);
  expect(food.code).toBe(CODE);
  expect(Object.values(food.nutrients).every((value) => value === null)).toBe(true);
});

test("liest nur eigene Felder, nichts aus dem Prototyp", () => {
  const answer = JSON.parse(`{"nutrition":{"aggregated_set":{"per":"100g","nutrients":{"__proto__":{"fat":{"value":12}}}}}}`);
  expect(toFood(CODE, answer).nutrients.fat).toBeNull();
});

test("Texte ohne Steuerzeichen, HTML bleibt bloßer Text, höchstens 200 Zeichen", () => {
  const food = toFood(CODE, product({}, { product_name: "  <img src=x onerror=alert(1)>\u0000Kekse\u202E\n\tmit   Hafer ", brands: "B".repeat(500) }));
  expect(food.name).toBe("<img src=x onerror=alert(1)>Kekse mit Hafer");
  expect(food.brand).toBe("B".repeat(200));
});

test("leere oder falsche Texte werden leer", () => {
  expect(toFood(CODE, product({}, { product_name: " \u0007 ", brands: 42 }))).toMatchObject({ name: null, brand: null });
  expect(toFood(CODE, product({}, { product_name: ["Kekse"], brands: { name: "B" } }))).toMatchObject({ name: null, brand: null });
});

test("kürzt nicht mitten in einem Zeichen", () => {
  expect(Array.from(toFood(CODE, product({}, { product_name: "🍪".repeat(300) })).name!)).toHaveLength(200);
});

// Abfrage bei Open Food Facts, gegen einen Nachbau auf diesem Rechner

type Handler = (request: IncomingMessage, response: ServerResponse) => void;
let handle: Handler;
const requests: IncomingMessage[] = [];
let server: Server;
let address: string;
const logged: unknown[][] = [];

beforeAll(async () => {
  server = createServer((request, response) => {
    requests.push(request);
    handle(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  address = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => {
  requests.length = 0;
  logged.length = 0;
  session.signedIn = true;
  vi.stubEnv("OPEN_FOOD_FACTS_URL", address);
  for (const level of ["log", "info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...args) => void logged.push(args));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  // Der Barcode verrät, was jemand isst. Er steht in keinem Protokoll.
  expect(JSON.stringify(logged)).not.toMatch(/2001234567893|1234567893/);
});

const json = (status: number, body: unknown): Handler => (_, response) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

test("fragt mit festen Feldern und stellt sich ohne Personendaten vor", async () => {
  handle = json(200, { code: CODE, status: "success", product: product() });
  const result = await fetchFood(CODE);
  expect(result).toEqual({ kind: "found", food: toFood(CODE, product()) });
  expect(requests).toHaveLength(1);
  const [request] = requests;
  expect(request!.method).toBe("GET");
  expect(request!.url).toBe(`/api/v3.6/product/${CODE}?fields=product_name,brands,nutrition`);
  expect(request!.headers["user-agent"]).toBe("HealthTracker/1.0 (https://github.com/Leosen03/health-tracker)");
  expect(request!.headers.cookie).toBeUndefined();
  expect(request!.headers.authorization).toBeUndefined();
  expect(JSON.stringify(request!.headers)).not.toContain("@");
});

test.each([
  ["404", json(404, { status: "failure", result: { id: "product_not_found" } }), "unknown"],
  ["429", json(429, {}), "busy"],
  ["500", json(500, { error: "kaputt" }), "broken"],
  ["503", (_, response) => response.writeHead(503).end("<html>Wartung</html>"), "broken"],
  ["200 ohne Produkt", json(200, { status: "failure" }), "broken"],
  ["200 mit Produkt als Text", json(200, { status: "success", product: "Kekse" }), "broken"],
  ["200 mit Liste", json(200, [product()]), "broken"],
  ["kein JSON", (_, response) => response.writeHead(200).end("<html>Kekse</html>"), "broken"],
  ["Verbindung bricht ab", (request) => request.socket.destroy(), "broken"],
] satisfies [string, Handler, string][])("Antwort %s heißt %s", async (_name, handler, kind) => {
  handle = handler;
  expect(await fetchFood(CODE)).toEqual({ kind });
});

test("folgt keiner Weiterleitung", async () => {
  handle = (request, response) => {
    if (request.url!.startsWith("/api/")) return response.writeHead(302, { location: `${address}/anderswo` }).end();
    json(200, { product: product() })(request, response);
  };
  expect(await fetchFood(CODE)).toEqual({ kind: "broken" });
  expect(requests.map(({ url }) => url)).not.toContain("/anderswo");
});

test("bricht eine riesige Antwort nach 256 KB ab", async () => {
  handle = (_, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ product: product({}, { product_name: "K".repeat(300_000) }) }));
  };
  expect(await fetchFood(CODE)).toEqual({ kind: "broken" });
});

test("hört bei einer endlosen Antwort auf zu lesen", async () => {
  let sent = 0;
  handle = (_, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.write('{"product":{"product_name":"');
    const chunk = "K".repeat(16_384);
    const timer = setInterval(() => {
      sent += chunk.length;
      response.write(chunk);
    }, 1);
    response.on("close", () => clearInterval(timer));
  };
  expect(await fetchFood(CODE)).toEqual({ kind: "broken" });
  expect(sent).toBeLessThan(5_000_000);
});

test("gibt nach 8 Sekunden auf", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("fetch", (_: unknown, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));
  let result: unknown;
  void fetchFood(CODE).then((value) => (result = value));
  await vi.advanceTimersByTimeAsync(7_999);
  expect(result).toBeUndefined();
  await vi.advanceTimersByTimeAsync(1);
  expect(result).toEqual({ kind: "broken" });
});

test.each(["https://example.org", "http://localhost.example.org:80", "http://127.0.0.1.example:1", "file:///etc/passwd", "http://localhost:80/pfad"])("fremde Adresse %s in der Umgebung gilt nicht", async (url) => {
  vi.stubEnv("OPEN_FOOD_FACTS_URL", url);
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    asked.push(String(input));
    return new Response("{}", { status: 404 });
  });
  await fetchFood(CODE);
  expect(asked).toEqual([`https://world.openfoodfacts.org/api/v3.6/product/${CODE}?fields=product_name,brands,nutrition`]);
});

test.each(["../2001234567893", "2001234567893?x=1", "200123456789", "", "2001234567893/"])("ungeprüfter Code %j fragt gar nicht erst", async (code) => {
  handle = json(200, { product: product() });
  expect(await fetchFood(code)).toEqual({ kind: "broken" });
  expect(requests).toHaveLength(0);
});

// Aktion für den Browser

test("Aktion prüft den Code selbst noch einmal", async () => {
  handle = json(200, { product: product() });
  expect(await lookUp("2001234567894")).toEqual({ kind: "invalid", error: expect.stringContaining("Prüfziffer") });
  expect(await lookUp({ code: CODE } as unknown as string)).toMatchObject({ kind: "invalid" });
  expect(requests).toHaveLength(0);
  expect(await lookUp(" 200-1234-567893 ")).toMatchObject({ kind: "found", food: { name: "Haferkekse" } });
});

test("Aktion nur mit Anmeldung", async () => {
  session.signedIn = false;
  handle = json(200, { product: product() });
  await expect(lookUp(CODE)).rejects.toThrow("NEXT_REDIRECT");
  expect(requests).toHaveLength(0);
});

test("Marken: erst Deutschland, dann Ähnliches, dann weltweit, und das Suchwort steht in keinem Protokoll", async () => {
  const hit = { code: CODE, product_name: "Haferkekse", nutriments: { "energy-kcal_100g": 452 } };
  handle = (request, response) => json(200, { hits: request.url!.includes("germany") ? [] : [hit] })(request, response);
  expect(await fetchBrands("Geheimkekse")).toMatchObject({ kind: "found", hits: [{ name: "Haferkekse", kcal: 452 }] });
  expect(requests.map(({ url }) => new URL(url!, address).searchParams.get("q"))).toEqual(['Geheimkekse AND countries:"en:germany"', 'Geheimkekse~2 AND countries:"en:germany"', "Geheimkekse"]);
  requests.length = 0;
  handle = json(200, { hits: [] });
  expect(await fetchBrands("Geheimkekse Nuss")).toEqual({ kind: "found", hits: [], similar: false });
  expect(requests).toHaveLength(4);
  requests.length = 0;
  expect(await fetchBrands("ab")).toEqual({ kind: "found", hits: [], similar: false });
  expect(requests).toHaveLength(0);
  // Zu wenige genaue Treffer: Ähnliches kommt dahinter, und fällt das aus, bleiben die genauen.
  const near = { ...hit, code: "2009876543213", product_name: "Geheimkeks" };
  handle = (request, response) => json(200, { hits: request.url!.includes("%7E2") ? [hit, near] : [hit] })(request, response);
  expect(await fetchBrands("Geheimkekse")).toMatchObject({ similar: false, hits: [{ name: "Haferkekse" }, { name: "Geheimkeks" }] });
  handle = (request, response) => json(request.url!.includes("%7E2") ? 500 : 200, { hits: [hit] })(request, response);
  expect(await fetchBrands("Geheimkekse")).toMatchObject({ kind: "found", hits: [{ name: "Haferkekse" }] });
  handle = (request, response) => json(200, { hits: request.url!.includes("%7E2") ? [near] : [] })(request, response);
  expect(await fetchBrands("Geheimkekse")).toMatchObject({ similar: true, hits: [{ name: "Geheimkeks" }] });
  for (const [status, body, kind] of [[429, {}, "busy"], [500, {}, "broken"], [404, {}, "broken"], [200, { hits: "nein" }, "broken"]] as const) {
    handle = json(status, body);
    expect(await fetchBrands("Geheimkekse")).toEqual({ kind });
  }
  expect(JSON.stringify(logged)).not.toContain("Geheimkekse");
});
