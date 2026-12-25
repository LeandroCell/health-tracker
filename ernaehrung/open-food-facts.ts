import "server-only";
import { type Lookup, toFood } from "./naehrwerte";

const ADDRESS = "https://world.openfoodfacts.org";
const FIELDS = "product_name,brands,nutrition";
const USER_AGENT = "HealthTracker/1.0 (https://github.com/Leosen03/health-tracker)";
const TIMEOUT_MS = 8_000;
const MAX_BYTES = 256 * 1024;

/** Nur Browsertests stellen auf einen Nachbau auf diesem Rechner um. Jede andere Adresse gilt nicht. */
function address() {
  const test = process.env.OPEN_FOOD_FACTS_URL;
  return test && /^http:\/\/localhost:\d{1,5}$/.test(test) ? test : ADDRESS;
}

/** Der Barcode verrät, was jemand isst. Ins Protokoll kommt deshalb nur die Art des Fehlers. */
function broken(kind: string): Lookup {
  console.error("Open Food Facts:", kind);
  return { kind: "broken" };
}

/** Liest höchstens MAX_BYTES. Die Größenangabe im Kopf der Antwort kann fehlen oder falsch sein. */
async function readText(response: Response) {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** Fragt ein Produkt ab. `code` muss schon mit parseBarcode geprüft sein. */
export async function fetchFood(code: string): Promise<Lookup> {
  if (!/^(\d{8}|\d{13,14})$/.test(code)) return broken("ungeprüfter Code");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("Zeitlimit", "TimeoutError")), TIMEOUT_MS);
  try {
    const response = await fetch(`${address()}/api/v3.6/product/${code}?fields=${FIELDS}`, {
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
    const text = await readText(response);
    if (text === null) return broken("Antwort zu groß");
    let answer: unknown;
    try {
      answer = JSON.parse(text);
    } catch {
      return broken("kein JSON");
    }
    const product = typeof answer === "object" && answer !== null && !Array.isArray(answer) && Object.hasOwn(answer, "product") ? (answer as { product: unknown }).product : undefined;
    if (typeof product !== "object" || product === null || Array.isArray(product)) return broken("kein Produkt in der Antwort");
    return { kind: "found", food: toFood(code, product) };
  } catch (error) {
    return broken(error instanceof Error ? error.name : "unbekannter Fehler");
  } finally {
    clearTimeout(timer);
  }
}
