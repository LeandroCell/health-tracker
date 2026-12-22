# Offene Fragen (Aufgabe 0.1)

Antworten hier eintragen. Danach ist 0.1 erledigt. Keine Gesundheitsdaten eintragen.

## Fragen von Justin an Leandro

| Nr. | Frage | Antwort |
|---|---|---|
| 1 | Welches Handy, und welche Garmin soll es werden? Sie muss den „HRV-Status“ messen, sonst fehlt der Erholung ein Wert. | offen |
| 2 | Welche drei Module sind am wichtigsten? | offen |
| 3 | Passt die Aufteilung, oder wird getauscht? Am einfachsten: Training gegen Ernährung. | offen |
| 4 | Ist die Speicherung bei Supabase in Ordnung? | offen |
| 5 | Soll der Coach genutzt werden? | offen |
| 6 | Wie viele Stunden pro Woche ungefähr? | offen |

## Beim Ausarbeiten aufgefallen

| Nr. | Punkt | Empfehlung | Nötig bis |
|---|---|---|---|
| A | **Wer verwaltet Vercel?** Das Repo liegt jetzt bei Leandro, nicht wie vorgeschlagen bei Justin. Vercel veröffentlicht im Gratis-Tarif bei privaten Repos nur Commits, deren Autor das Vercel-Konto besitzt. Bekommt Leandro auch Vercel, hätte er Datenbank **und** Foto-Schlüssel in einer Hand, und Justins Fotos wären vor ihm nicht mehr geschützt. | Vercel bleibt bei Justin. Er veröffentlicht geprüfte Stände von Hand. In 0.7 testen, ob das mit dem Repo bei Leandro klappt. | 0.2 |
| B | **Garmin liefert vielleicht nicht alles.** Die FAQ nennt nur „häufig genutzte“ Werte und keine Liste. Schlaf, HRV, Body Battery und ältere Werte sind nicht zugesagt. | Vor dem Uhrenkauf in der Garmin-Dokumentation nachsehen. | Uhrenkauf |
| C | **Quelle von Hand.** Das Format kennt nur Apple und Garmin. Der Weight Tracker und eigene Trainings brauchen eine dritte Quelle. | `manual` ergänzen. | 1.1 |
| D | **Zwei Quellen für denselben Wert.** `daily_metrics` erlaubt pro Person, Tag und Messwert nur einen Wert. Kommt das Gewicht aus Apple Health und aus dem Weight Tracker, überschreibt eins das andere. | Vorrang festlegen: von Hand vor Uhr. | 1.1 |
| E | **Reisen.** Der Kurzbefehl füllt sieben Tage auf und kennt nur die aktuelle Zeitzone. Nach einer Reise könnten ältere Tage falsch zugeordnet werden. | In 0.4 ausprobieren, in 1.1 entscheiden. | 1.1 |
| F | **Ordner fehlen** für Mitteilungen (3.3), Jahresrückblick (9.1), Erfolge (9.2). Die Daten für Widgets (9.3) baut Leandro, `widgets` gehört aber Justin. | Bei Beginn der Stufe festlegen. | 3 und 9 |
| G | **Technik.** Der Vorschlag nennt kein Framework. | Next.js mit TypeScript, Vitest, Playwright. | 0.2 |
| H | **Fehlende Dateien.** Der Vorschlag nennt `konzept-health-tracker.md` und `roadmap.md`. Beide liegen hier nicht vor. | Justin fragen, ob es sie gibt, und dann mit SPEC und Plan abgleichen. | 0.1 |
