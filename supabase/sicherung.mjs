// Sichert alle Werte verschlüsselt auf den eigenen Rechner und spielt sie zurück. Anleitung: docs/sicherung.md
// Aufruf über supabase/sicherung.ps1, damit Schlüssel und Passwort nie im Klartext auf der Platte liegen.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

/** Reihenfolge nach dem Hauptschlüssel, damit das Lesen in Teilen nichts auslässt. */
export const TABLES = [
  { name: "daily_metrics", order: "person_id,day,metric,source" },
  { name: "sleep_segments", order: "person_id,start_at,phase" },
  { name: "health_values", order: "person_id,metric,day,hour,source" },
  { name: "health_requests", order: "person_id,metric,day" },
  { name: "sync_runs", order: "id" },
  { name: "entries", order: "id" },
  { name: "entry_fields", order: "id" },
  { name: "weight_profile", order: "person_id" },
  { name: "weight_entries", order: "person_id,day" },
  { name: "settings", order: "person_id" },
  { name: "reminders", order: "person_id" },
  // Haken verweisen auf Gewohnheiten und kommen beim Zurückspielen deshalb danach.
  { name: "habits", order: "id" },
  { name: "habit_checks", order: "person_id,habit_id,day" },
  { name: "foods", order: "id" },
  { name: "food_log", order: "id" },
  { name: "nutrition_goals", order: "person_id" },
  // Zutaten verweisen auf Rezepte.
  { name: "recipes", order: "id" },
  { name: "recipe_items", order: "recipe_id,id" },
  { name: "shopping_items", order: "id" },
  // Ein Foto ist groß. Die Fotos bleiben verschlüsselt, den Schlüssel hat Justin.
  { name: "weight_photos", order: "id", page: 10 },
];
/**
 * Schlüssel erzeugt nach einem Verlust jeder neu, und jedes Gerät für Mitteilungen wird neu eingeschaltet.
 * Auch Freigaben schaltet jeder neu ein, sonst machte das Zurückspielen eine Rücknahme rückgängig.
 */
export const NOT_INCLUDED = ["ingest_keys", "read_keys", "push_devices", "shares"];

const PAGE = 1000;
// Aufbau der Datei: Kennung, Salz (16), Startwert (12), Prüfwert (16), verschlüsselter Inhalt.
const MAGIC = Buffer.from("HTSICHERUNG1");

/** @typedef {{ url: string, key: string, password: string }} Access */

/** @param {Access} access @param {string} path @param {RequestInit} [init] */
async function call({ url, key }, path, init) {
  const response = await fetch(`${url}${path}`, {
    ...init,
    headers: { apikey: key, "content-type": "application/json", ...init?.headers },
    signal: AbortSignal.timeout(30_000),
  });
  // Den Text der Antwort nicht weitergeben, er kann Werte enthalten.
  if (!response.ok) throw new Error(`Supabase antwortet auf ${path.split("?")[0]} mit ${response.status}`);
  return response;
}

/** @param {Access} access @param {string} table */
async function countRows(access, table) {
  const response = await call(access, `/rest/v1/${table}?select=*&limit=1`, { headers: { prefer: "count=exact" } });
  return totalOf(response);
}

/** Gesamtzahl aus „0-999/1201“. @param {Response} response */
function totalOf(response) {
  const total = Number(response.headers.get("content-range")?.split("/")[1]);
  if (!Number.isInteger(total)) throw new Error("Supabase nennt keine Anzahl der Zeilen");
  return total;
}

/**
 * Jeder Teil beginnt mit der letzten Zeile des vorigen. Steht dort eine andere, haben sich Zeilen
 * verschoben, und beim Weiterlesen würde unbemerkt etwas fehlen. Nicht erkennbar ist nur, wenn davor
 * gleichzeitig eine Zeile gelöscht und eine andere eingefügt wird: Die neue steht dann erst in der nächsten Sicherung.
 * @param {Access} access @param {{ name: string, order: string, page?: number }} table
 */
async function readTable(access, { name, order, page = PAGE }) {
  const keyOf = (/** @type {Record<string, unknown>} */ row) => order.split(",").map((column) => row[column]).join("|");
  /** @type {Record<string, unknown>[]} */
  const rows = [];
  for (;;) {
    const offset = Math.max(rows.length - 1, 0);
    const response = await call(access, `/rest/v1/${name}?select=*&order=${order}&limit=${page}&offset=${offset}`, { headers: { prefer: "count=exact" } });
    const total = totalOf(response);
    /** @type {Record<string, unknown>[]} */
    const part = await response.json();
    const last = rows.at(-1);
    const first = last && part.shift();
    const moved = last && (!first || keyOf(first) !== keyOf(last));
    rows.push(...part);
    if (moved || (part.length === 0 && rows.length !== total)) throw new Error(`${name} hat sich während der Sicherung geändert. Bitte noch einmal starten.`);
    if (rows.length >= total) return rows;
  }
}

/** Höchstens 1000 Konten, wir haben zwei. @param {Access} access */
async function readAccounts(access) {
  const { users } = await (await call(access, "/auth/v1/admin/users?per_page=1000")).json();
  return users.map((/** @type {{ id: string, email: string }} */ { id, email }) => ({ id, email }));
}

/** @param {string} password @param {Buffer} salt */
const deriveKey = (password, salt) => scryptSync(password.normalize("NFC"), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });

/** @param {object} data @param {string} password */
function encrypt(data, password) {
  const [salt, iv] = [randomBytes(16), randomBytes(12)];
  const cipher = createCipheriv("aes-256-gcm", deriveKey(password, salt), iv).setAAD(MAGIC);
  const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(data))), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
}

/** @param {Buffer} bytes @param {string} password */
function decrypt(bytes, password) {
  let position = 0;
  const take = (/** @type {number} */ length) => bytes.subarray(position, (position += length));
  if (!take(MAGIC.length).equals(MAGIC)) throw new Error("Das ist keine Sicherung des Health Trackers");
  const [salt, iv, tag] = [take(16), take(12), take(16)];
  try {
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(password, salt), iv, { authTagLength: 16 }).setAAD(MAGIC).setAuthTag(tag);
    return JSON.parse(gunzipSync(Buffer.concat([decipher.update(bytes.subarray(position)), decipher.final()])).toString());
  } catch {
    throw new Error("Falsches Passwort oder beschädigte Datei");
  }
}

/** @param {Record<string, object[]>} tables @returns {Record<string, number>} */
const countAll = (tables) => Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length]));

/** @param {Access} access @param {string} folder */
export async function backUp(access, folder) {
  if (access.password.length < 16) throw new Error("Das Passwort der Sicherung braucht mindestens 16 Zeichen");
  /** @type {Record<string, object[]>} */
  const tables = {};
  for (const table of TABLES) tables[table.name] = await readTable(access, table);
  // Entstand eine Gewohnheit erst, als ihre Tabelle schon gelesen war, fehlt sie hier. Ihre Haken würden das Zurückspielen abbrechen.
  const habits = new Set(tables.habits?.map((row) => /** @type {{ id: string }} */ (row).id));
  tables.habit_checks = tables.habit_checks?.filter((row) => habits.has(/** @type {{ habit_id: string }} */ (row).habit_id)) ?? [];
  // Dasselbe gilt für ein neues Rezept und seine Zutaten.
  const recipes = new Set(tables.recipes?.map((row) => /** @type {{ id: string }} */ (row).id));
  tables.recipe_items = tables.recipe_items?.filter((row) => recipes.has(/** @type {{ recipe_id: string }} */ (row).recipe_id)) ?? [];
  const createdAt = new Date().toISOString();
  const bytes = encrypt({ createdAt, source: access.url, accounts: await readAccounts(access), tables }, access.password);

  const file = join(folder, `health-tracker-${createdAt.replace(/[:.]/g, "-")}.sicherung`);
  if (existsSync(file)) throw new Error("Diese Sicherung gibt es schon");
  // Erst prüfen, dann unter dem endgültigen Namen ablegen: Was so heißt, lässt sich auch lesen.
  const draft = `${file}.teil`;
  try {
    writeFileSync(draft, bytes, { flag: "wx" });
    const counts = countAll(decrypt(readFileSync(draft), access.password).tables);
    renameSync(draft, file);
    return { file, counts };
  } catch (error) {
    rmSync(draft, { force: true });
    throw error;
  }
}

/** @param {Access} access @param {string} file @param {{ addMissing?: boolean }} [options] */
export async function restore(access, file, { addMissing = false } = {}) {
  const { createdAt, source, accounts, tables } = decrypt(readFileSync(file), access.password);
  if (!addMissing) {
    for (const { name } of TABLES) if (await countRows(access, name)) throw new Error(`Das Ziel ${access.url} enthält schon Daten (${name}). Kommen sie von einem abgebrochenen Versuch, mit -Ergaenzen fortsetzen.`);
  }
  for (const { name, page = PAGE } of TABLES) {
    const rows = tables[name] ?? [];
    for (let start = 0; start < rows.length; start += page) {
      // Vorhandene Zeilen bleiben, wie sie sind.
      await call(access, `/rest/v1/${name}`, { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(rows.slice(start, start + page)) });
    }
    const total = await countRows(access, name);
    if (addMissing ? total < rows.length : total !== rows.length) throw new Error(`${name}: ${total} Zeilen im Ziel, ${rows.length} in der Sicherung`);
  }
  return { createdAt, source, accounts, counts: countAll(tables) };
}

if (import.meta.main) {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, SICHERUNG_PASSWORT: password } = process.env;
  const [command, path, option] = process.argv.slice(2);
  try {
    if (!url || !key || !password || !path) throw new Error("Bitte über supabase/sicherung.ps1 starten, siehe docs/sicherung.md");
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/*$/.test(url)) throw new Error("Die Adresse muss die Form https://….supabase.co haben");
    const access = { url: url.replace(/\/+$/, ""), key, password };
    if (command === "sichern") {
      const { file, counts } = await backUp(access, path);
      console.log(`Gesichert: ${file}`, counts);
    } else if (command === "zurueckspielen") {
      const { createdAt, source, accounts, counts } = await restore(access, path, { addMissing: option === "--ergaenzen" });
      console.log(`Zurückgespielt: Stand ${createdAt} aus ${source} nach ${access.url}`, counts, accounts);
    } else throw new Error(`Unbekannter Befehl: ${command}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Unbekannter Fehler");
    process.exitCode = 1;
  }
}
