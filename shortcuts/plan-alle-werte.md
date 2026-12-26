# Alle Messwerte speichern

Der Kurzbefehl kann seit Fassung 5 jeden der 166 Messwerte aus [health-werte.mjs](health-werte.mjs) schicken. Hier bekommen sie einen Platz. Für weitere Messwerte ist danach keine Migration nötig, nur eine Zeile in `empfang/messwerte.ts`.

**Status:** Gebaut am 26.12.2026 (Justin), in `health-test` angelegt, in `health-echt` noch nicht. Tabellen in `supabase/migrations/20270105000000_alle_werte.sql`. Der erste Entwurf stand hier bis zum 26.12.2026.

## Tabellen

- **`health_values`**: ein Messwert je Stunde und je Tag, mit Anzahl, Summe, Minimum, Schnitt und Maximum. `hour = 24` ist der ganze Tag, die Datenbank rechnet ihn aus den Stunden. So passen beide immer zusammen, und ein Jahr lässt sich mit 365 Zeilen zeichnen.
- **`health_requests`**: wonach der Server gefragt hat, je Messwert und Tag, wann die Antwort kam und wie oft seit den letzten Messungen nichts kam.

Geändert gegenüber dem Entwurf:

- Die **Quelle** gehört zur Eindeutigkeit, wie bei `daily_metrics`. Sonst überschreiben sich Apple und Garmin.
- Die Namen sind unsere eigenen (`heart_rate` statt `Heart Rate`), damit Garmin dieselben benutzen kann.
- `health_requests` merkt sich auch den **Tag**. Sonst fragt der Server nach seltenen Werten wie VO₂max bei jedem Start.

`health_values` ersetzt das geplante `hourly_metrics`. `daily_metrics` und `sleep_segments` bleiben, wie sie sind. Einzelne Messungen speichern wir nicht.

## Regeln

- **Ein Tag wird ersetzt:** Kommen Messungen für einen Tag an, verschwinden die bisherigen Apple-Zeilen dieses Messwerts und Tages. Kommt nichts an, bleibt alles stehen: Bei gesperrtem iPhone liefert Health manchmal leere Listen.
- **Uhr vor iPhone:** Zählen beide gleichzeitig, gilt die Uhr. Das iPhone füllt nur Lücken, wie bei den Schritten.
- **Einheiten:** Der Server rechnet in eine feste Einheit um (km, kcal, °C). Kennt er eine Einheit nicht oder kann er eine Zahl nicht lesen, speichert er von diesem Tag nichts und fragt später noch einmal. Ins Protokoll kommen nur der Name der Einheit und die Anzahl der Zahlen.
- **Stunde:** Es zählt der Beginn einer Messung am Ort. Die Handgelenktemperatur steht deshalb bei der Stunde des Einschlafens, ab 18 Uhr gehört sie zur Nacht auf den nächsten Tag. Wer sie anzeigt, nimmt deshalb die Stunden und nicht den Tageswert. Bei der Zeitumstellung im Herbst fallen zwei Stunden in eine Zeile.

## Wonach der Server fragt

iOS bricht den Kurzbefehl mit einer Meldung ab, wenn es einen Wert in Health noch nie gab. Deshalb:

1. Erst Schritte, Ruhepuls, HRV und Schlaf wie bisher. Nur wenn dort nichts fehlt, kommt mehr dran.
2. Bis zu drei verlässliche Messwerte, höchstens sieben Tage zurück, der jüngste Tag zuerst. Verlässlich heißt: Es kamen schon Messungen an, und die letzte Frage blieb nicht offen.
3. Dahinter höchstens **ein** Messwert, der abbrechen könnte. Bricht iOS dort ab, sind die anderen schon gesendet. Danach ist drei Stunden Pause für solche Versuche, damit nicht eine Meldung auf die andere folgt.
4. Bleibt die Antwort aus, fragt der Server immer seltener. Gab es den Wert noch nie: am nächsten Tag, danach jede Woche. Gab es ihn schon: nach drei Stunden, nach einem Tag, danach jede Woche.
5. Jeder Tag wird zweimal geholt: am nächsten Morgen und nach 12 Uhr, wenn die Uhr alles übertragen hat. War die Antwort leer, fragt der Server am Tag danach noch einmal. Nach drei Versuchen ohne Messungen ist Schluss.
6. Fehlt ein älterer Tag bei den Schritten, kommen die Messwerte trotzdem jede zweite Minute dran. Sonst hielte ein Tag ganz ohne Uhr und iPhone alles auf.
7. Fehlen die Tabellen oder ist die Datenbank dort gestört, fragt der Server nur nach dem Bisherigen. Der Kurzbefehl läuft weiter.

## Reihenfolge der Messwerte

1. Puls, Aktivitätskalorien, Trainingsminuten, Stehminuten, Strecke, Stockwerke
2. Blutsauerstoff, Atemfrequenz, Handgelenktemperatur, VO₂max, Gehpuls
3. Später: Gehen, Laufen, Lautstärke, Ereignisse wie Achtsamkeit und Händewaschen
4. Später: Ernährung, Symptome, Blutwerte. Nur, was jemand wirklich einträgt

## Dateien

- `empfang/luecken.ts`: Uhr vor iPhone, auch für den Import
- `empfang/messwerte.ts`: Liste der Messwerte mit Einheiten und Grenzen, Messungen zu Stundenwerten
- `empfang/faellig.ts`: wonach als Nächstes gefragt wird
- `app/api/ingest/next`, `app/api/ingest/health`: fragen und annehmen
- `supabase/migrations/20270105000000_alle_werte.sql`: Tabellen, `ask_health_values`, `save_health_values`, Herunterladen und Löschen

## Ausrollen

1. SQL-Datei in `health-test`, Kontrollabfrage (`docs/supabase-einrichten.md`, Abschnitt 18), dann Vorschau testen.
2. SQL-Datei in `health-echt`, **bevor** der Pull Request zusammengeführt wird.
3. Beim ersten Mal fragt das iPhone je Messwert nach dem Zugriff. Gab es einen Wert noch nie, kommt eine Meldung.
4. Nach zwei Tagen im Protokoll von Vercel nach „unbekannter Einheit“ und „unlesbaren Zahlen“ suchen. Wie das iPhone Einheiten und Zahlen in Spalten schreibt, ist noch nicht mit echten Daten geprüft. Kommt gar nichts an, hilft `readAs: "rows"` in `app/api/ingest/next/route.ts`, ohne neuen Kurzbefehl.

## Tests

- iPhone und Uhr gleichzeitig, Zahlen mit Komma und mit Punkt, Einheiten (km und mi, kcal und kJ, 0,97 und 97 %)
- Tage mit 23 und 25 Stunden, doppeltes Senden, leere Antwort, Konto des anderen, nie gemessener Wert, unbekannte Einheit
