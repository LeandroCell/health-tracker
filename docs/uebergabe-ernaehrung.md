# Übergabe: Umbau der Ernährung

Für Leandro und Leandros Claude. Justin hat den Ordner `ernaehrung` am 26.12.2026 großflächig umgebaut ([Pull Request 64](https://github.com/Leosen03/health-tracker/pull/64)), obwohl er Leandro gehört. Zuständig bleibt Leandro. Lies das hier, bevor du dort weiterarbeitest oder `main` in einen offenen Zweig holst.

## Was anders ist

| Bereich | Vorher | Jetzt |
|---|---|---|
| Seite `/eintragen/ernaehrung` | begann mit dem Tag | beginnt mit der Suche „Was gab es?“, darunter „Zuletzt gegessen“ |
| Suche | nur Barcode und Nummer | nach Namen, auch vertippt oder nach Gehör |
| Funde von Open Food Facts | nur ansehen | eintragen mit Menge und Tageszeit |
| Einträge des Tages | eine Liste „Einträge“ | Gruppe „Einträge“ mit einer Liste je Tageszeit |
| Abschnitt „Produkt suchen“ | | heißt „Barcode“ |

Keine neue Tabelle und keine SQL-Datei. `food_log` ist unverändert.

## Neue Dateien

- `suche.tsx`: Suchfeld und Trefferlisten
- `menge.tsx`: Blatt mit Menge, Nährwerten und Tageszeit
- `suchen.ts`: reine Suchlogik, Abfrage für Marken, Tageszeiten (`DAY_PARTS`, `dayPart`, `toInstantOf`)
- `klang.ts`: gleich Klingendes nach der Kölner Phonetik
- `grundlage.ts`, `grundlebensmittel.json`, `grundlebensmittel.py`: 7.140 amtliche Grundlebensmittel und wie sie entstehen
- `app/grundlebensmittel.json/route.ts`: liefert die Liste an das Gerät

## Geänderte Funktionen

- `protokoll-aktionen.ts`: neu ist `logFound()`. Der Browser nennt nur Quelle, Kennung und Menge, Name und Nährwerte holt der Server. `when()` hat ein drittes, freiwilliges Argument `part` für die Tageszeit.
- `protokoll-daten.ts`: neu sind `getRecent()`, `getLogged()` und `toEntry()`. `getLog()` nutzt jetzt `toEntry()`.
- `open-food-facts.ts`: neu ist `fetchBrands()`.
- `ui/blatt.tsx`: `Sheet` kann mit `row` eine ganze Zeile zum Knopf machen.

## Konflikte mit deinen offenen Zweigen

Betroffen sind `l/5.3-rezepte`, `l/5.4-koffein`, `l/6.1-freigaben`, `l/6.3-vergleich` und `l/3.1-langsame-geraete`, denn alle enthalten den Stand der Rezepte. Vier Dateien stoßen durch den Umbau zusammen. In allen vier gilt: **beides behalten.** Weitere Konflikte, etwa in `docs/` und den Tests zur Sicherung, kommen von den Trainings (4.2), die schon in `main` sind.

Hol `main` zuerst in `l/5.3-rezepte` und danach diesen Zweig in die anderen. Dann löst du es nur einmal.

1. **`app/eintragen/ernaehrung/page.tsx`**: beide Importe behalten. `Promise.all` lädt danach `getLog`, `getGoals`, `getFoods`, `getRecent` und `getRecipes`.
2. **`protokoll-aktionen.ts`**: Du hast `when()` nach `protokoll-daten.ts` verschoben. Lass es dort, übernimm aber die neue Fassung mit `part`. Sonst landet Nachgetragenes in der falschen Tageszeit.
3. **`protokoll-daten.ts`**: `toEntry()` um deine Felder `recipe` und `recipeLog` ergänzen, statt das alte `data.map` zurückzuholen. So kennen sie auch `getRecent()` und `getLogged()`.
4. **`tag.tsx`**: `byRecipe()` innerhalb jeder Tageszeit anwenden, also auf `shown` statt auf alle `entries`. Die Zutaten eines Rezepts haben dieselbe Uhrzeit und bleiben so zusammen.

In den Browsertests ist „Einträge“ jetzt `getByRole("group", …)` statt `getByRole("list", …)`.

## Bitte entscheiden

- **Zutaten unter „Zuletzt gegessen“:** Mit den Rezepten tauchen dort auch einzelne Zutaten auf. Falls das stört, in `getRecent()` Zeilen mit `recipe_log` auslassen.
- **Lizenz:** Einträge speichern eine Kopie der Werte von Open Food Facts (ODbL). Die Begründung steht in [decisions.md](decisions.md), rechtlich geprüft ist sie nicht.
- **Tageszeiten:** Die Grenzen 11, 15 und 18 Uhr sind ein Vorschlag, sie stehen in `DAY_PARTS`.

## Danach prüfen

`npm run check`. Für einen schnellen Zwischenstand reicht nach `npm run build` auch `npx playwright test ernaehrung protokoll lebensmittelsuche`.
