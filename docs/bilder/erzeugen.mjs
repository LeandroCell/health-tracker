// Zeichnet Roadmap, Module und Datenweg für das README, hell und dunkel.
// Der Fortschritt kommt aus tasks/todo.md. Aufruf: node docs/bilder/erzeugen.mjs
// titel-*.webp und funktionen-*.webp macht aufnahmen.mjs.
import { readFileSync, writeFileSync } from "node:fs";

const todo = readFileSync(new URL("../../tasks/todo.md", import.meta.url), "utf8");
// Gebaut ist eine Aufgabe, wenn sie abgehakt ist oder darunter eine Zeile „Stand“ steht. So erklärt es auch todo.md.
const tasks = [...todo.matchAll(/^- \[(.)\] \*\*((\d)\.\d+) ·.*((?:\r?\n {2}- .*)*)/gm)].map(([, mark, id, stage, notes]) => ({ id, stage: Number(stage), accepted: mark === "x", built: mark === "x" || /^ {2}- Stand\b/m.test(notes) }));
const stages = [...todo.matchAll(/^## Stufe (\d): (.+?)\r?$/gm)].map(([, nr, name]) => ({ nr: Number(nr), name, tasks: tasks.filter((task) => task.stage === Number(nr)) }));
const count = (list) => list.filter((task) => task.built).length;
const done = count(tasks);
const total = tasks.length;
if (stages.length !== 10 || total !== 61) throw new Error(`todo.md anders als erwartet: ${stages.length} Stufen, ${total} Aufgaben`);
const isAccepted = (stage) => stage.tasks.every((task) => task.accepted);
const accepted = tasks.filter((task) => task.accepted).length;
const isTaskBuilt = (id) => {
  const task = tasks.find((entry) => entry.id === id);
  if (!task) throw new Error(`Aufgabe ${id} fehlt in todo.md`);
  return task.built;
};

const W = 720;
const TEAL = "#30b0c7";
const INDIGO = "#5856d6";
const TEAL_DEEP = "#1b7d92"; // dunkler, damit weiße Schrift lesbar bleibt
const themes = {
  hell: { card: "#f2f2f7", tile: "#ffffff", label: "#000000", second: "#5c5c61", line: "#d1d1d6", track: "#dcdce2", bar: INDIGO, from: TEAL, good: "#1a6b3a", goodSoft: "#dff3e6" },
  dunkel: { card: "#000000", tile: "#1c1c1e", label: "#ffffff", second: "#a1a1a8", line: "#3a3a3c", track: "#3a3a3c", bar: "#8e8cff", from: "#40c8e0", good: "#6fe39a", goodSoft: "#12351f" },
};

const text = (x, y, size, fill, value, { weight = 400, anchor = "start", spacing = 0 } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}">${value}</text>`;
const tile = (x, y, w, h, t, r = 24) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${t.tile}"/>`;
const svg = (h, title, t, body, style = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"><title>${title}</title>${style}<rect width="${W}" height="${h}" rx="40" fill="${t.card}"/>${body}</svg>\n`;

const check = (x, y, color, scale = 1) => `<path transform="translate(${x} ${y}) scale(${scale})" d="M-8 0.500L-2.500 6L8 -5.500" fill="none" stroke="${color}" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>`;
const contents = ["Weg von der Uhr in die App", "Konto, Heute, Sicherung", "Trends und alte Health-Daten", "Alles, was die Uhr nicht misst", "Pläne, Sätze, Bestwerte", "Barcode, Makros, Rezepte", "Teilen und Challenges", "Fragen zu eigenen Daten", "Experimente, PDF für den Arzt", "Jahresrückblick und Widgets"];

/** Drei Blöcke: ganz abgenommene Stufen, angefangene Stufen und der Rest. */
function roadmap(t) {
  const rowH = 92;
  const groups = [
    ["Fertig", stages.filter(isAccepted)],
    ["Wird gerade gemacht", stages.filter((stage) => !isAccepted(stage) && count(stage.tasks) > 0)],
    ["Kommt noch", stages.filter((stage) => count(stage.tasks) === 0)],
  ].filter(([, list]) => list.length);
  let y = 316;
  const blocks = groups.map(([name, list]) => {
    const now = name === "Wird gerade gemacht";
    const top = y;
    const height = 74 + list.length * rowH + 14;
    y += height + 20;
    const [ink, soft, line] = now ? ["#ffffff", "#e4e3ff", "#ffffff55"] : [t.label, t.second, t.track];
    const middle = (i) => top + 74 + i * rowH + 40;
    const rows = list.map((stage, i) => {
      const at = middle(i);
      const full = isAccepted(stage);
      const width = (196 - 5 * (stage.tasks.length - 1)) / stage.tasks.length;
      // Abgenommene zuerst, dann gebaute, damit die Leiste wie ein Fortschritt aussieht.
      const bars = [...stage.tasks].sort((a, b) => b.accepted + b.built - a.accepted - a.built).map((task, k) => {
        const fill = task.accepted ? (now ? "#ffffff" : t.bar) : task.built ? (now ? "#7fdcec" : t.from) : now ? "#ffffff3d" : t.track;
        return `<rect x="${(456 + k * (width + 5)).toFixed(1)}" y="${at + 12}" width="${width.toFixed(1)}" height="10" rx="5" fill="${fill}"/>`;
      }).join("");
      return `<circle cx="80" cy="${at}" r="23" fill="${now ? "#ffffff" : full ? t.bar : t.track}"/>
${full ? check(80, at, t.tile, 1.15) : text(80, at + 8, 23, now ? INDIGO : t.label, stage.nr, { weight: 700, anchor: "middle" })}
${text(124, at - 3, 27, ink, stage.name, { weight: 700, spacing: -0.3 })}
${text(124, at + 27, 21, soft, contents[stage.nr])}
${text(652, at - 3, 22, soft, `${count(stage.tasks)}/${stage.tasks.length}`, { anchor: "end", weight: 600 })}
${bars}`;
    }).join("\n");
    return `<rect x="28" y="${top}" width="664" height="${height}" rx="34" fill="${now ? INDIGO : t.tile}"/>
${text(56, top + 48, 25, ink, name, { weight: 700, spacing: -0.2 })}
<line x1="80" x2="80" y1="${middle(0)}" y2="${middle(list.length - 1)}" stroke="${line}" stroke-width="4"/>
${rows}`;
  }).join("\n");
  const share = (n) => (n / total) * 624;
  const legend = [[t.bar, accepted, "abgenommen"], [t.from, done - accepted, "im Test"], [t.track, total - done, "kommen noch"]]
    .map(([color, n, name], i) => `<circle cx="${[58, 292, 474][i]}" cy="253" r="10" fill="${color}"/>${text([78, 312, 494][i], 261, 23, t.second, `<tspan fill="${t.label}" font-weight="700">${n}</tspan> ${name}`)}`).join("\n");
  return svg(y + 8, `Roadmap: ${done} von ${total} Aufgaben gebaut, davon ${accepted} abgenommen`, t, `${text(46, 128, 96, t.label, done, { weight: 700, spacing: -4 })}
${text(172, 92, 28, t.label, `von ${total} Aufgaben gebaut`, { weight: 700, spacing: -0.3 })}
${text(172, 126, 23, t.second, "Abgenommen ist, was auch im Alltag geprüft ist")}
<clipPath id="r"><rect x="48" y="172" width="624" height="22" rx="11"/></clipPath>
<g clip-path="url(#r)"><rect x="48" y="172" width="624" height="22" fill="${t.track}"/>
<rect x="48" y="172" width="${share(done).toFixed(1)}" height="22" fill="${t.from}"/>
<rect x="48" y="172" width="${share(accepted).toFixed(1)}" height="22" fill="${t.bar}"/></g>
${legend}
${blocks}`);
}

function daten(t) {
  const box = (x, y, w, name, sub, dot) => `${tile(x, y, w, 128, t, 28)}
${dot ? `<circle cx="${x + 36}" cy="${y + 46}" r="9" fill="${dot}"/>` : ""}
${dot ? text(x + 58, y + 55, 28, t.label, name, { weight: 700 }) : text(x + w / 2, y + 55, 28, t.label, name, { weight: 700, anchor: "middle" })}
${dot ? text(x + 28, y + 96, 23, t.second, sub) : text(x + w / 2, y + 96, 23, t.second, sub, { anchor: "middle" })}`;
  const line = (d, color) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" opacity="0.35"/><path class="f" d="${d}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="0.100 27.900"/>`;
  const style = `<style>
@media (prefers-reduced-motion: no-preference) { .f { animation: f 1.6s linear infinite } }
@keyframes f { to { stroke-dashoffset: -28 } }
</style>`;
  return svg(640, "Weg der Daten: Apple Watch und Garmin zur Datenbank in der EU, von dort zur Web-App", t, `
${line("M196 176 C196 232 344 208 344 254", TEAL)}
<path d="M524 176 C524 232 376 208 376 254" fill="none" stroke="${t.bar}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 13" opacity="0.6"/>
${line("M360 390 V460", t.second)}
${box(40, 48, 312, "Apple Watch", "iPhone sendet selbst", TEAL)}
${box(368, 48, 312, "Garmin", "Folgt mit der Uhr", t.bar)}
${box(120, 260, 480, "Datenbank in der EU", "Jeder sieht nur die eigenen Daten")}
${box(120, 466, 480, "Web-App", "iPhone und PC, hell und dunkel")}`, style);
}

// Die Aufgabe vorn entscheidet: Ist sie gebaut, gilt das Modul als fertig.
const modules = [
  ["1.8", "Heute", "Erholung mit Begründung", "J", "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M5 19l1.7-1.7M17.3 6.7L19 5"],
  ["2.3", "Schlaf", "Phasen und Rhythmus", "J", "M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.500 10.500z"],
  ["2.4", "Herz und Körper", "Puls, HRV, Blutdruck", "L", "M12 20S3.500 15 3.500 9.200A4.300 4.300 0 0 1 12 7.400A4.300 4.300 0 0 1 20.500 9.200C20.500 15 12 20 12 20z"],
  ["2.1", "Archiv", "Alte Health-Daten", "J", "M3 5h18v4H3zM5 9v10h14V9M10 13h4"],
  ["3.1", "Tagebuch", "Stimmung und Koffein", "L", "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"],
  ["3.2", "Gewohnheiten", "Serien und Ziele", "J", "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.500l2.800 2.800L16 9.500"],
  ["4.3", "Training", "Pläne und Bestwerte", "J", "M7 6v12M17 6v12M4 9v6M20 9v6M7 12h10"],
  ["5.2", "Ernährung", "Barcode und Makros", "L", "M4 6v12M8 6v12M11 6v12M15 6v12M17.500 6v12M20.500 6v12"],
  ["6.3", "Zu zweit", "Challenges, Vergleich", "JL", "M9 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM15 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12z"],
  ["7.3", "Coach", "Fragen an Claude", "JL", "M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5"],
  ["8.2", "Labor", "Eigene Experimente", "J", "M9 3h6M10 3v6L5 19a1.500 1.500 0 0 0 1.300 2h11.400A1.500 1.500 0 0 0 19 19L14 9V3M7.500 15h9"],
  ["8.6", "Gesundheitsakte", "PDF für den Arzt", "L", "M6 3h8l4 4v14H6zM12 10v6M9 13h6"],
];

function module(t) {
  const names = { J: "Justin", L: "Leandro", JL: "Beide" };
  const ready = modules.filter(([task]) => isTaskBuilt(task)).length;
  const cards = modules.map(([task, name, sub, who, icon], i) => {
    const x = 40 + (i % 2) * 328;
    const y = 144 + Math.floor(i / 2) * 176;
    const built = isTaskBuilt(task);
    const fill = who === "J" ? TEAL_DEEP : who === "L" ? INDIGO : t.second;
    const glyph = who === "JL" ? t.tile : "#ffffff";
    return `${tile(x, y, 312, 160, t, 28)}
<rect x="${x + 24}" y="${y + 20}" width="48" height="48" rx="13" fill="${fill}"/>
<path transform="translate(${x + 34} ${y + 30}) scale(1.167)" d="${icon}" fill="none" stroke="${glyph}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
${text(x + 86, y + 52, 21, t.second, names[who])}
${built ? `<rect x="${x + 184}" y="${y + 26}" width="108" height="36" rx="18" fill="${t.goodSoft}"/>${check(x + 206, y + 44, t.good, 0.75)}${text(x + 222, y + 51, 20, t.good, "Läuft", { weight: 700 })}` : text(x + 288, y + 52, 21, t.second, `Stufe ${task[0]}`, { anchor: "end" })}
${text(x + 24, y + 104, 27, t.label, name, { weight: 700 })}
${text(x + 24, y + 136, 22, t.second, sub)}`;
  }).join("\n");
  return svg(144 + 6 * 176 + 24, `Zwölf Module, ${ready} davon laufen`, t, `${text(48, 74, 44, t.label, "Zwölf Module", { weight: 700, spacing: -1 })}${text(48, 112, 24, t.second, `${ready} laufen, die anderen folgen in ihrer Stufe`)}${cards}`);
}

for (const [mode, t] of Object.entries(themes))
  for (const [name, draw] of Object.entries({ roadmap, daten, module }))
    writeFileSync(new URL(`${name}-${mode}.svg`, import.meta.url), draw(t));
console.log(`${done} von ${total} Aufgaben gebaut, 6 Grafiken geschrieben.`);
