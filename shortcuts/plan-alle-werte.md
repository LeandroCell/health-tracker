# Alle Messwerte speichern

Der Kurzbefehl kann seit Fassung 5 jeden der 166 Messwerte aus [health-werte.mjs](health-werte.mjs) schicken. Hier bekommen sie einen Platz. Für weitere Messwerte ist danach keine Migration nötig, nur eine Zeile in `empfang/messwerte.ts`.

**Status:** Gebaut am 26.12.2026 (Justin), in `health-test` angelegt, in `health-echt` noch nicht. Tabellen in `supabase/migrations/20270105000000_alle_werte.sql`. Der erste Entwurf stand hier bis zum 26.12.2026.

## Tabellen

- **`health_values`**: ein Messwert je Stunde und je Tag, mit Anzahl, Summe, Minimum, Schnitt und Maximum. `hour = 24` ist der ganze Tag, die Datenbank rechnet ihn aus den Stunden. So passen beide immer zusammen, und ein Jahr lässt sich mit 365 Zeilen zeichnen.
- **`health_requests`**: wonach der Server gefragt hat, je Messwert und Tag, und wann die Antwort kam.

Geändert gegenüber dem Entwurf:

- Die **Quelle** gehört zur Eindeutigkeit, wie bei `daily_metrics`. Sonst überschreiben sich Apple und Garmin.
- Die Namen sind unsere eigenen (`heart_rate` statt `Heart Rate`), damit Garmin dieselben benutzen kann.
- `health_requests` merkt sich auch den **Tag**. Sonst fragt der Server nach seltenen Werten wie VO₂max bei jedem Start.

`health_values` ersetzt das geplante `hourly_metrics`. `daily_metrics` und `sleep_segments` bleiben, wie sie sind. Einzelne Messungen speichern wir nicht.

## Regeln

- **Ein Tag wird ersetzt:** Kommen Messungen für einen Tag an, verschwinden die bisherigen Apple-Zeilen dieses Messwerts und Tages. Kommt nichts an, bleibt alles stehen: Bei gesperrtem iPhone liefert Health manchmal leere Listen.
- **Uhr vor iPhone:** Zählen beide gleichzeitig, gilt die Uhr. Das iPhone füllt nur Lücken, wie bei den Schritten.
- **Einheiten:** Der Server rechnet in eine feste Einheit um (km, kcal, °C). Kennt er eine Einheit nicht, speichert er nichts und schreibt nur ihren Namen ins Protokoll.
- **Stunde:** Es zählt der Beginn einer Messung am Ort. Die Handgelenktemperatur steht deshalb bei der Stunde des Einschlafens, ab 18 Uhr gehört sie zur Nacht auf den nächsten Tag. Bei der Zeitumstellung im Herbst fallen zwei Stunden in eine Zeile.

## Wonach der Server fragt

iOS bricht den Kurzbefehl mit einer Meldung ab, wenn es einen Wert in Health noch nie gab. Deshalb:

1. Erst Schritte, Ruhepuls, HRV und Schlaf wie bisher. Nur wenn dort nichts fehlt, kommt mehr dran.
2. Bis zu drei bekannte Messwerte, höchstens sieben Tage zurück, der jüngste Tag zuerst.
3. Dahinter höchstens **ein** Messwert, der noch nie beantwortet wurde. Bricht iOS dort ab, sind die anderen schon gesendet. Bleibt die Antwort aus, folgt der zweite Versuch am nächsten Tag, danach nur noch einer je Woche.
4. Jeder Tag wird höchstens zweimal geholt: einmal am nächsten Morgen und einmal nach 12 Uhr, wenn die Uhr alles übertragen hat.
5. Ging eine Antwort verloren, kommt die Frage nach einer Stunde wieder. Bleibt ein bekannter Messwert drei Tage stumm, gilt er wieder als unbekannt.
6. Fehlen die Tabellen oder ist die Datenbank dort gestört, fragt der Server nur nach dem Bisherigen. Der Kurzbefehl läuft weiter.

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
4. Nach zwei Tagen im Protokoll von Vercel nach „unbekannter Einheit“ suchen. Wie das iPhone die Einheiten schreibt, ist noch nicht mit echten Daten geprüft.

## Tests

- iPhone und Uhr gleichzeitig, Zahlen mit Komma und mit Punkt, Einheiten (km und mi, kcal und kJ, 0,97 und 97 %)
- Tage mit 23 und 25 Stunden, doppeltes Senden, leere Antwort, Konto des anderen, nie gemessener Wert, unbekannte Einheit
