# Plan 2.1/2.3: Alle alten Nächte mit Phasen

**Ziel:** Der Health-Export bringt auch die Schlafphasen alter Nächte. Im Schlafmodul leuchten sie als Nordlicht, für Woche, Monat und Jahr.

**Warum zusammen:** Das Schlafmodul zeigt nur fünf Wochen. Ohne neue Ansicht sähe man die geladenen Phasen nirgends.

**Keine neue Tabelle, keine neue Bibliothek.** Der Server darf `sleep_segments` schon lesen und einfügen.

## Paket 1: Einlesen und speichern

- `import/rechnen.ts`: `collect()` merkt sich auch „Awake“. `Found` bekommt `nights: { day: string; segments: SleepSegment[] }[]`, die älteste zuerst. Gleiche Regeln wie die Schlafdauer: nur Uhr und iPhone, Tag des Aufwachens (Beginn + 6 Std., Berlin), ohne den Tag des Exports. Dieselbe Phase mit demselben Beginn zählt einmal. Nächte ohne Schlaf oder über 24 Std. fallen weg. „InBed“ zählt nicht, „Asleep“ und „AsleepUnspecified“ werden `unspecified`.
- `import/paket.ts`: Pakete aus ganzen Nächten, höchstens 4.500 Phasen (Vertrag: 5.000, Firewall: 30 Anfragen in 10 Minuten).
- `app/api/import/route.ts`: nimmt `values` oder `segments`. Prüfen mit `parseIngest` und `splitSegments`.
- `import/speichern.ts`: `saveNights()`. Nächte, die schon Phasen haben, bleiben unverändert. Der Rest kommt mit `resolution=ignore-duplicates` dazu, ein Paket ist eine Anweisung, also ganz oder gar nicht.
- `tests/support/supabase.ts`: Nachbau für Lesen mit Seiten und Einfügen.
- Tests: Phasen richtig zugeordnet, Überschneidung, doppelt, Zeitumstellung, Tag des Exports fehlt, Pakete teilen keine Nacht, zweimal laden ergibt dasselbe, vorhandene Nacht bleibt, fremdes Konto, Unterbrechung.

## Paket 2: Nordlicht im Schlafmodul

- `schlaf/nordlicht.tsx`: Canvas. Jede Nacht ist ein Strahl vom Einschlafen bis zum Aufwachen, die Farbe zeigt die Phase, Tiefschlaf leuchtet am hellsten. Sanftes Wehen, bei „Bewegung reduzieren“ still. Ziehen oder Pfeiltasten wählen eine Nacht, der Text darüber nennt Datum, Dauer und Uhrzeiten.
- `schlaf/werte.ts`: `getPhasesIn(period)`, je vier Seiten zu 1.000 Zeilen gleichzeitig, bis eine nicht voll ist.
- Steht unter „Verlauf“ über dem Diagramm und folgt derselben Zeitraumwahl. In der Tagesansicht und ohne Phasen fehlt es.
- Tests: Woche und Jahr, Auswahl mit Finger und Tastatur, ohne Phasen, 320 Punkte, größte Schrift, stilles Bild.

## Paket 3: Import-Seite

- Nach dem Lesen erscheint das Nordlicht aller Nächte als Vorschau, beim Laden füllt es sich mit dem Fortschritt.

## Abschluss

- `tasks/todo.md` nur bei 2.1 und 2.3, `README.md` nur „Schlaf“ und „Archiv“. Bilder nicht neu machen, sonst gibt es Konflikte mit PR 53.
- Build, Vitest, ESLint, TypeScript, Playwright, Bilder ansehen, Pull Request gegen `main`, Auto-Fix an.
