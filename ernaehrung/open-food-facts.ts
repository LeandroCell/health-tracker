import "server-only";
import { type Lookup, toFood } from "./naehrwerte";
import { type BrandHit, SCOPES, brandQuery, toBrandHits } from "./suchen";

const ADDRESS = "https://world.openfoodfacts.org";
const SEARCH_ADDRESS = "https://search.openfoodfacts.org";
const FIELDS = "product_name,brands,nutrition";
const SEARCH_FIELDS = "code,product_name,brands,nutriments";
const USER_AGENT = "HealthTracker/1.0 (https://github.com/Leosen03/health-tracker)";
const TIMEOUT_MS = 8_000;
const MAX_BYTES = 256 * 1024;
/** 50 Treffer haben mit allen Nährwerten rund 250 KB. */
const MAX_SEARCH_BYTES = 2 * 1024 * 1024;

type Failure = Exclude<Lookup, { kind: "found" }>;

/** Nur Browsertests stellen auf einen Nachbau auf diesem Rechner um. Jede andere Adresse gilt nicht. */
function address(real: string) {
  const test = process.env.OPEN_FOOD_FACTS_URL;
  return test && /^http:\/\/localhost:\d{1,5}$/.test(test) ? test : real;
}

/** Barcode und Suchwort verraten, was jemand isst. Ins Protokoll kommt deshalb nur die Art des Fehlers. */
function broken(kind: string): Failure {
  console.error("Open Food Facts:", kind);
  return { kind: "broken" };
}

/** Liest höchstens `most` Bytes. Die Größenangabe im Kopf der Antwort kann fehlen oder falsch sein. */
async function readText(response: Response, most: number) {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > most) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

async function ask(url: string, most: number): Promise<{ kind: "answer"; answer: unknown } | Failure> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("Zeitlimit", "TimeoutError")), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { "user-agent": USER_AGENT, accept: "application/json" },
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      signal: controller.signal,
    });
    if (response.status === 404) {
      await response.body?.cancel();
      return { kind: "unknown" };
    }
    if (response.status === 429) {
      await response.body?.cancel();
      console.warn("Open Food Facts: zu viele Abfragen");
      return { kind: "busy" };
    }
    if (!response.ok) {
      await response.body?.cancel();
      return broken(`Status ${response.status}`);
    }
    const text = await readText(response, most);
    if (text === null) return broken("Antwort zu groß");
    try {
      return { kind: "answer", answer: JSON.parse(text) };
    } catch {
      return broken("kein JSON");
    }
  } catch (error) {
    return broken(error instanceof Error ? error.name : "unbekannter Fehler");
  } finally {
    clearTimeout(timer);
  }
}

/** Fragt ein Produkt ab. `code` muss schon mit parseBarcode geprüft sein. */
export async function fetchFood(code: string): Promise<Lookup> {
  if (!/^(\d{8}|\d{13,14})$/.test(code)) return broken("ungeprüfter Code");
  const result = await ask(`${address(ADDRESS)}/api/v3.6/product/${code}?fields=${FIELDS}`, MAX_BYTES);
  if (result.kind !== "answer") return result;
  const { answer } = result;
  const product = typeof answer === "object" && answer !== null && !Array.isArray(answer) && Object.hasOwn(answer, "product") ? (answer as { product: unknown }).product : undefined;
  if (typeof product !== "object" || product === null || Array.isArray(product)) return broken("kein Produkt in der Antwort");
  return { kind: "found", food: toFood(code, product) };
}

/** So viele genaue Treffer reichen. Darunter kommt Ähnliches dazu. */
const ENOUGH = 5;

/** Markenprodukte aus Deutschland. Gibt es dort kaum welche, kommt dazu, was ähnlich heißt oder klingt, danach die ganze Welt und einzelne Wörter. */
export async function fetchBrands(input: string): Promise<{ kind: "found"; hits: BrandHit[]; similar: boolean } | Exclude<Failure, { kind: "unknown" }>> {
  let hits: BrandHit[] = [];
  let similar = false;
  for (const scope of SCOPES) {
    const query = brandQuery(input, scope);
    if (!query) continue;
    const parameters = new URLSearchParams({ q: query, langs: "de", page_size: "50", fields: SEARCH_FIELDS });
    const result = await ask(`${address(SEARCH_ADDRESS)}/search?${parameters}`, MAX_SEARCH_BYTES);
    const found = result.kind === "answer" ? toBrandHits(result.answer) : null;
    if (!found) {
      if (hits.length) break;
      if (result.kind === "answer") broken("unerwartete Antwort der Suche");
      return { kind: result.kind === "busy" ? "busy" : "broken" };
    }
    if (!hits.length) similar = scope === "similar" || scope === "some";
    hits = [...hits, ...found.filter(({ code }) => !hits.some((hit) => hit.code === code))];
    if (hits.length >= ENOUGH || (hits.length && scope !== "germany")) break;
  }
  return { kind: "found", hits, similar: similar && hits.length > 0 };
}
