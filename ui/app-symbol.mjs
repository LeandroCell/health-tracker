// Zeichnet das Symbol für den Home-Bildschirm. Aufruf: node ui/app-symbol.mjs
// Es füllt das ganze Quadrat ohne Transparenz, die runden Ecken schneidet das Gerät.
import { chromium } from "@playwright/test";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24235c"/><stop offset="1" stop-color="#121130"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fcbe0"/><stop offset="1" stop-color="#2797ae"/></linearGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d7bf0"/><stop offset="1" stop-color="#5451cf"/></linearGradient>
</defs>
<rect width="512" height="512" fill="url(#g)"/>
<g transform="translate(76 141.5) scale(4.0909)">
<circle cx="28" cy="28" r="28" fill="url(#l)"/><circle cx="60" cy="28" r="28" fill="url(#r)"/>
<path d="M44 5.02a28 28 0 0 1 0 45.96a28 28 0 0 1 0-45.96z" fill="#ffffff"/>
</g></svg>`;

const browser = await chromium.launch();
for (const [size, path] of [[180, "app/apple-icon.png"], [192, "public/symbole/app-192.png"], [512, "public/symbole/app-512.png"]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path });
  await page.close();
}
await browser.close();
