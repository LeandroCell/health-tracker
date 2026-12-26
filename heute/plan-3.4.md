# Plan 3.4: Morgen und Abend

**Ziel:** Morgens ein Bericht über Nacht und gestern, abends ein kurzer Rückblick auf den Tag. Beides liest nur, was schon da ist. Neue Tabellen braucht es nicht.

**Bild:** Der Horizont. Unter der Linie liegt die Nacht, so tief wie die Schlafphasen. Über der Linie zieht die Sonne vom Aufwachen bis Mitternacht, auf ihrem Bogen liegen die Einträge des Tages.

## Regeln

- „Heute“ zeigt oben eine Karte: von 4 bis 12 Uhr zum Morgenbericht (`/morgen`), ab 18 Uhr zum Rückblick (`/abend`). Beide Seiten lassen sich immer öffnen.
- Von Mitternacht bis 4 Uhr gehört der Rückblick zum vergangenen Tag. Einträge nach Mitternacht zählen zum neuen Tag (`docs/decisions.md`), der Rückblick lässt sie weg.
- Der Tag eines Eintrags richtet sich nach seiner eigenen Zeitzone. Alles andere zählt nach deutscher Zeit, wie in der übrigen App.
- Fehlt die Nacht, steht das da, und die Erholung von gestern erscheint nicht unter „Letzte Nacht“. Uhrzeiten gibt es nur mit Schlafphasen. Nichts wird geschätzt.
- „Wach seit“ steht im Rückblick nur nach einer Nacht ab drei Stunden, die nicht schon am Vorabend endet. Gerechnet wird aus Zeitpunkten, das stimmt auch auf Reisen. Nach Mitternacht steht nur noch die Uhrzeit des Aufwachens da.
- Fällt ein Teil aus (Tagebuch, Schlafphasen, Gewohnheiten), bleibt der Rest stehen, und ein Satz nennt den Ausfall.
- Stimmung, Energie und Stress: der letzte Eintrag des Tages. Koffein, Alkohol und Übungen: die Summe.
- Notizen erscheinen nicht. Keine Bewertung des Tages, keine Ratschläge.

## Dateien

- `heute/bericht.ts`: Tageszeit, Tagebuch eines Tages, Zeilen der Berichte
- `heute/horizont.ts`: Linie, Sonne und Punkte als Zahlen
- `heute/himmel.tsx`, `heute/bericht.module.css`: das Bild
- `heute/berichte.tsx`: Karte und beide Seiten mit ihren Werten
- `app/morgen/page.tsx`, `app/abend/page.tsx`

## Prüfen

- Ohne Daten, ohne Phasen, ohne Tagebuch, Ladefehler nur im Tagebuch oder nur bei den Schlafphasen
- Schlaf am Vorabend, Nickerchen, sehr frühes Aufstehen
- Doppelte Schriftgröße, 320 px, Rückkehr in die App ohne Flackern
- Grenzen 3:59, 4:00, 11:59, 12:00, 17:59, 18:00 und Mitternacht, beide Zeitumstellungen
- Einträge kurz vor und nach Mitternacht, auch aus einer anderen Zeitzone
- Das Konto des anderen
