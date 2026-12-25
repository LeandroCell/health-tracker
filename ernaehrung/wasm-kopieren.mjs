// Der Barcode-Leser lädt seine WASM-Datei sonst von einem CDN. So kommt sie von der eigenen Adresse.
// Läuft vor `next build` und `next dev`. Das Ziel steht in .gitignore.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const source = createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm");
mkdirSync("public/zxing", { recursive: true });
copyFileSync(source, "public/zxing/zxing_reader.wasm");
