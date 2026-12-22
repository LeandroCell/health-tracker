# Offene Fragen (Aufgabe 0.1)

Das Repo ist öffentlich. Persönliche Antworten (Handy, Uhr, Zeit pro Woche) klären wir direkt miteinander. Hier steht nur „geklärt“ und, falls nötig, die Folge für das Projekt.

## Fragen von Justin an Leandro

| Nr. | Frage | Stand |
|---|---|---|
| 1 | Welches Handy, und welche Garmin soll es werden? Sie muss den „HRV-Status“ messen, sonst fehlt der Erholung ein Wert. | geklärt. Die Uhr hält keine Stufe auf |
| 2 | Welche drei Module sind am wichtigsten? | Training, Ernährung, Herz und Körper. Die Reihenfolge der Stufen bleibt |
| 3 | Passt die Aufteilung, oder wird getauscht? Am einfachsten: Training gegen Ernährung. | Aufteilung bleibt |
| 4 | Ist die Speicherung bei Supabase in Ordnung? | ja |
| 5 | Soll der Coach genutzt werden? | Leandro vorerst nicht. Vor Stufe 7 fragen wir neu |
| 6 | Wie viele Stunden pro Woche ungefähr? | geklärt |

## Beim Ausarbeiten aufgefallen

| Nr. | Punkt | Empfehlung | Nötig bis |
|---|---|---|---|
| E | **Reisen.** Der Kurzbefehl füllt sieben Tage auf und kennt nur die aktuelle Zeitzone. Nach einer Reise könnten ältere Tage falsch zugeordnet werden. Beim Auffüllen überschreibt er außerdem ihre gespeicherte Zeitzone. | In 0.4 ausprobieren, in 1.1 entscheiden. | 1.1 |
| F | **Ordner fehlen** für Mitteilungen (3.3), Jahresrückblick (9.1), Erfolge (9.2). Die Daten für Widgets (9.3) baut Leandro, `widgets` gehört aber Justin. | Bei Beginn der Stufe festlegen. | 3 und 9 |

## Geklärt am 22.12.2026

| Nr. | Punkt | Ergebnis |
|---|---|---|
| A | Wer verwaltet Vercel? | Justin. Das Repo ist dafür öffentlich. Die Verbindung testen wir in 0.2 und 0.7 |
| B | Garmin liefert vielleicht nicht alles | Genutzt wird, was kommt. Der Rest ist für Garmin nicht verfügbar |
| C | Quelle für Eingaben von Hand | `manual` als dritte Quelle. Justin bestätigt in 1.1 |
| D | Zwei Quellen für denselben Wert | Beide bleiben gespeichert, angezeigt wird von Hand vor Uhr. Justin bestätigt in 1.1 |
| G | Welche Technik? | Next.js mit TypeScript, Vitest und Playwright |
| H | Abgleich mit Justins zwei Dateien | Alle 59 Aufgaben stimmen überein. Fehlende Hinweise stehen jetzt in `tasks/todo.md` unter „Beachten“, Ideen ohne Aufgabe in `SPEC.md` unter „Später“. Die Dateien bleiben bei Justin |
