// Zeichnet die Grafiken für das README, hell und dunkel.
// Der Fortschritt kommt aus tasks/todo.md. Aufruf: node docs/bilder/erzeugen.mjs
import { readFileSync, writeFileSync } from "node:fs";

const todo = readFileSync(new URL("../../tasks/todo.md", import.meta.url), "utf8");
const stages = [...todo.matchAll(/^## Stufe (\d): (.+?)\r?$/gm)].map(([, nr, name]) => {
  const tasks = [...todo.matchAll(new RegExp(`^- \\[(.)\\] \\*\\*${nr}\\.\\d+ ·`, "gm"))];
  const passed = todo.includes(`- [x] **Stufe ${nr} bestanden**`);
  return { nr: Number(nr), name, total: tasks.length, done: tasks.filter((t) => t[1] === "x").length, passed };
});
const total = stages.reduce((n, s) => n + s.total, 0);
const done = stages.reduce((n, s) => n + s.done, 0);
if (stages.length !== 10 || total !== 59) throw new Error(`todo.md anders als erwartet: ${stages.length} Stufen, ${total} Aufgaben`);
const current = stages.find((s) => !s.passed)?.nr;

const W = 720;
const TEAL = "#30b0c7";
const INDIGO = "#5856d6";
const TEAL_DEEP = "#1b7d92"; // dunkler, damit weiße Schrift lesbar bleibt
const themes = {
  hell: { card: "#f2f2f7", tile: "#ffffff", label: "#000000", second: "#5c5c61", line: "#d1d1d6", track: "#e5e5ea", bar: INDIGO },
  dunkel: { card: "#000000", tile: "#1c1c1e", label: "#ffffff", second: "#a1a1a8", line: "#3a3a3c", track: "#3a3a3c", bar: "#8e8cff" },
};

const text = (x, y, size, fill, value, { weight = 400, anchor = "start", spacing = 0 } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}">${value}</text>`;
const tile = (x, y, w, h, t, r = 24) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${t.tile}"/>`;
const svg = (h, title, t, body, style = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"><title>${title}</title>${style}<rect width="${W}" height="${h}" rx="40" fill="${t.card}"/>${body}</svg>\n`;

function titel(t) {
  const values = [["Schlaf", "7 h 40"], ["Ruhepuls", "54"], ["HRV", "62 ms"]];
  const style = `<style>
@media (prefers-reduced-motion: no-preference) {
  .l { animation: l 1.1s cubic-bezier(.22,1,.36,1) }
  .r { animation: r 1.1s cubic-bezier(.22,1,.36,1) }
  .m { animation: m 1.4s ease-out }
}
@keyframes l { from { transform: translateX(-70px) } }
@keyframes r { from { transform: translateX(70px) } }
@keyframes m { 0%, 65% { opacity: 0 } }
</style>`;
  return svg(740, "Health Tracker. Zwei Uhren, eine App.", t, `
<g transform="translate(272 72) scale(2)">
<circle class="l" cx="28" cy="28" r="28" fill="${TEAL}"/><circle class="r" cx="60" cy="28" r="28" fill="${INDIGO}"/>
<path class="m" d="M44 5.02a28 28 0 0 1 0 45.96a28 28 0 0 1 0-45.96z" fill="#ffffff"/></g>
${text(360, 280, 72, t.label, "Health Tracker", { weight: 700, anchor: "middle", spacing: -2 })}
${text(360, 332, 30, t.second, "Zwei Uhren, eine App.", { anchor: "middle" })}
${tile(40, 392, 640, 140, t, 28)}
${text(72, 440, 24, t.second, "Erholung")}
${text(72, 498, 46, t.label, "Gut", { weight: 700, spacing: -1 })}
${text(648, 456, 24, t.second, "Alle drei Werte liegen", { anchor: "end" })}
${text(648, 488, 24, t.second, "besser als dein Schnitt.", { anchor: "end" })}
${values.map(([name, value], i) => `${tile(40 + i * 218, 548, 204, 120, t, 28)}${text(64 + i * 218, 594, 24, t.second, name)}${text(64 + i * 218, 640, 36, t.label, value, { weight: 700, spacing: -0.5 })}`).join("\n")}
${text(360, 710, 22, t.second, "Entwurf mit erfundenen Werten", { anchor: "middle" })}`, style);
}

function roadmap(t) {
  const rowH = 76;
  const top = 232;
  const rows = stages.map((s, i) => {
    const y = top + i * rowH;
    const now = s.nr === current;
    const width = (s.done / s.total) * 120;
    const note = now ? "Hier sind wir" : s.nr === 4 || s.nr === 5 ? `Gleichzeitig mit Stufe ${9 - s.nr}` : "";
    return `${i ? `<line x1="112" x2="680" y1="${y}" y2="${y}" stroke="${t.line}"/>` : ""}
<circle cx="80" cy="${y + 38}" r="21" fill="${now || s.passed ? INDIGO : t.track}"/>
${text(80, y + 46, 22, now || s.passed ? "#ffffff" : t.label, s.nr, { weight: 600, anchor: "middle" })}
${text(120, y + (note ? 34 : 46), 25, t.label, s.name, { weight: now ? 700 : 500 })}
${note ? text(120, y + 61, 20, t.second, note) : ""}
<rect x="480" y="${y + 34}" width="120" height="8" rx="4" fill="${t.track}"/>
${width ? `<rect x="480" y="${y + 34}" width="${width.toFixed(1)}" height="8" rx="4" fill="${t.bar}"/>` : ""}
${text(656, y + 46, 22, t.second, `${s.done}/${s.total}`, { anchor: "end" })}`;
  }).join("\n");
  return svg(top + stages.length * rowH + 40, `Roadmap: ${done} von ${total} Aufgaben erledigt`, t, `
${text(48, 116, 72, t.label, `${done} von ${total}`, { weight: 700, spacing: -2 })}
${text(48, 160, 26, t.second, "Aufgaben erledigt")}
<rect x="48" y="184" width="624" height="12" rx="6" fill="${t.track}"/>
<rect x="48" y="184" width="${Math.max(12, (done / total) * 624).toFixed(1)}" height="12" rx="6" fill="${t.bar}"/>
${tile(40, top, 640, stages.length * rowH, t, 28)}
${rows}`);
}

function daten(t) {
  const box = (x, y, w, name, sub, dot) => `${tile(x, y, w, 128, t, 28)}
${dot ? `<circle cx="${x + 36}" cy="${y + 46}" r="9" fill="${dot}"/>` : ""}
${dot ? text(x + 58, y + 55, 28, t.label, name, { weight: 700 }) : text(x + w / 2, y + 55, 28, t.label, name, { weight: 700, anchor: "middle" })}
${dot ? text(x + 28, y + 96, 23, t.second, sub) : text(x + w / 2, y + 96, 23, t.second, sub, { anchor: "middle" })}`;
  const line = (d, color) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
  return svg(640, "Weg der Daten: Apple Watch und Garmin zur Datenbank in der EU, von dort zur Web-App", t, `
${line("M196 176 C196 232 344 208 344 254", TEAL)}
${line("M524 176 C524 232 376 208 376 254", INDIGO)}
${line("M360 390 V460", t.line)}
${box(40, 48, 312, "Apple Watch", "Kurzbefehl sendet", TEAL)}
${box(368, 48, 312, "Garmin", "Server holt ab", INDIGO)}
${box(120, 260, 480, "Datenbank in der EU", "Jeder sieht nur die eigenen Daten")}
${box(120, 466, 480, "Web-App", "iPhone und PC, hell und dunkel")}`);
}

const modules = [
  ["Heute", "Erholung mit Begründung", "J", "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M5 19l1.7-1.7M17.3 6.7L19 5"],
  ["Schlaf", "Phasen und Rhythmus", "J", "M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.500 10.500z"],
  ["Herz und Körper", "Puls, HRV, Blutdruck", "L", "M12 20S3.500 15 3.500 9.200A4.300 4.300 0 0 1 12 7.400A4.300 4.300 0 0 1 20.500 9.200C20.500 15 12 20 12 20z"],
  ["Archiv", "Alte Health-Daten", "J", "M3 5h18v4H3zM5 9v10h14V9M10 13h4"],
  ["Tagebuch", "Stimmung und Koffein", "L", "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"],
  ["Gewohnheiten", "Serien und Ziele", "J", "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.500l2.800 2.800L16 9.500"],
  ["Training", "Pläne und Bestwerte", "J", "M7 6v12M17 6v12M4 9v6M20 9v6M7 12h10"],
  ["Ernährung", "Barcode und Makros", "L", "M4 6v12M8 6v12M11 6v12M15 6v12M17.500 6v12M20.500 6v12"],
  ["Zu zweit", "Challenges, Vergleich", "JL", "M9 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM15 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12z"],
  ["Coach", "Fragen an Claude", "JL", "M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5"],
  ["Labor", "Eigene Experimente", "J", "M9 3h6M10 3v6L5 19a1.500 1.500 0 0 0 1.300 2h11.400A1.500 1.500 0 0 0 19 19L14 9V3M7.500 15h9"],
  ["Gesundheitsakte", "PDF für den Arzt", "L", "M6 3h8l4 4v14H6zM12 10v6M9 13h6"],
];

function module(t) {
  const cards = modules.map(([name, sub, who, icon], i) => {
    const x = 40 + (i % 2) * 328;
    const y = 104 + Math.floor(i / 2) * 176;
    const fill = who === "J" ? TEAL_DEEP : who === "L" ? INDIGO : t.second;
    const names = { J: "Justin", L: "Leandro", JL: "Beide" };
    const glyph = who === "JL" ? t.tile : "#ffffff";
    return `${tile(x, y, 312, 160, t, 28)}
<rect x="${x + 24}" y="${y + 20}" width="48" height="48" rx="13" fill="${fill}"/>
<path transform="translate(${x + 34} ${y + 30}) scale(1.167)" d="${icon}" fill="none" stroke="${glyph}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
${text(x + 288, y + 52, 21, t.second, names[who], { anchor: "end" })}
${text(x + 24, y + 104, 27, t.label, name, { weight: 700 })}
${text(x + 24, y + 136, 22, t.second, sub)}`;
  }).join("\n");
  return svg(104 + 6 * 176 + 24, "Die zwölf geplanten Module", t, `${text(48, 70, 40, t.label, "Zwölf Module", { weight: 700, spacing: -1 })}${cards}`);
}

for (const [mode, t] of Object.entries(themes))
  for (const [name, draw] of Object.entries({ titel, roadmap, daten, module }))
    writeFileSync(new URL(`${name}-${mode}.svg`, import.meta.url), draw(t));
console.log(`${done} von ${total} Aufgaben erledigt, 8 Grafiken geschrieben.`);
