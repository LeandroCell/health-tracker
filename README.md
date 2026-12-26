<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/titel-dunkel.webp">
  <img src="docs/bilder/titel-hell.webp" width="100%" alt="Health Tracker. Zwei Uhren, eine App. Drei Ansichten der App mit erfundenen Werten. Links der Schlaf: ein voller Mond, 8:10 Stunden, darunter die Phasen der Nacht als Säulen. In der Mitte zeigt eine leuchtende grüne Form die Erholung „Gut“, Grund: länger geschlafen, ruhigerer Puls. Rechts der Gewichtsverlauf mit Prognose.">
</picture>

Unsere Uhren sammeln viele Zahlen. Diese App erklärt, was sie bedeuten, und vergleicht dich nur mit dir selbst. Wir bauen sie für genau zwei Personen: Justin mit Apple Watch und Leandro mit Garmin. Zusätzliche Kosten: 0&nbsp;€.

**[Roadmap](#roadmap)** · **[Module](#module)** · **[Aufgaben](tasks/todo.md)** · **[Spezifikation](SPEC.md)** · **[Entscheidungen](docs/decisions.md)**

## Das läuft schon

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/funktionen-dunkel.webp">
  <img src="docs/bilder/funktionen-hell.webp" width="100%" alt="Schlaf: Unter dem Mond hängen die Phasen der Nacht an einer Wasserlinie, je tiefer der Schlaf, desto länger die Säule. Erholung: Gut, Normal oder Niedrig, immer mit dem Grund dazu. Gewicht: eine Linie mit Prognose. Gewohnheiten: zwölf grüne Ringe aus je sieben Stücken, in der Mitte die Serie. Tagebuch: Stimmung, Energie, Stress, Koffein und eigene Felder. Atemübung: ruhige Minuten, die danach im Tagebuch stehen. Kommt von selbst: Die Uhr misst, das iPhone sendet beim Öffnen einer App, die App erklärt die Werte.">
</picture>

### Für jeden Tag

- **Erholung:** Schlaf, Ruhepuls und HRV ziehen je an einer Seite der Form. Verglichen wird mit deinen letzten 30 Tagen, los geht es nach 14. Liegen mehrere Werte weit außerhalb deines üblichen Bereichs, steht das dabei.
- **Morgen und Abend:** Morgens liegt die Nacht als Linie unter dem Horizont, so tief wie dein Schlaf, und darüber geht die Sonne auf. Abends zieht sie bis Mitternacht über den Tag, deine Einträge liegen auf ihrem Bogen.
- **Schlaf:** Jede Nacht zum Antippen, mit Wach, REM, Kern und Tief. Ein ganzes Jahr leuchtet als Nordlicht, jede Nacht ist ein Strahl vom Einschlafen bis zum Aufwachen. Dazu Schlafkonto, Regelmäßigkeit und deine üblichen Zeiten.
- **Gewicht:** Wiegen dauert ein paar Sekunden, Fotos und Umfänge sind freiwillig. Fotos verschlüsselt der Server, bevor er sie speichert.
- **Gewohnheiten:** Bis zu zwölf eigene, mit einem Ziel von 1 bis 7 Tagen pro Woche. Abhaken geht direkt auf „Heute“. Jeder Haken wird ein Stück im Ring der Woche, dazu kommen Serien und Meilensteine.
- **Tagebuch:** Stimmung, Energie, Stress, Alkohol und eigene Felder. Koffein kommt per Tipp dazu, auch für Energydrinks.

### Im Hintergrund

- **Automatik:** Beim Öffnen einer App fragt der Kurzbefehl den Server, was fehlt, und holt bis zu sieben Tage nach. Er kennt 166 Messwerte aus Apple Health. Was er liest, bestimmt der Server, deshalb brauchen neue Funktionen keinen neuen Kurzbefehl.
- **Archiv:** Der Export aus Apple Health bringt die alten Werte in die App, auch die Schlafphasen früherer Nächte.
- **Deine Daten:** Alles lässt sich herunterladen oder löschen. Eigene Programme lesen mit einem Schlüssel, der nichts ändern kann. Einmal pro Woche entsteht eine verschlüsselte Sicherung.
- **Home-Bildschirm:** Die Web-App startet wie eine normale App, in Hell und Dunkel.

Alle Werte in den Bildern sind erfunden.

## Roadmap

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/roadmap-dunkel.svg">
  <img src="docs/bilder/roadmap-hell.svg" width="100%" alt="Roadmap mit zehn Stufen: 0 Techniktest, 1 Fundament, 2 Schlaf, Herz und Archiv, 3 Tagebuch und Gewohnheiten, 4 Training, 5 Ernährung, 6 Zu zweit, 7 Claude als Coach, 8 Labor und Gesundheitsakte, 9 Ausbau. Der Fortschritt steht in tasks/todo.md.">
</picture>

**Als Nächstes:** Morgenbericht und Rückblick am Abend, das Modul Herz und Körper und eine Tabelle für alle 166 Messwerte. Die Schlafphasen müssen noch zeigen, dass sie auf dem iPhone jeden Morgen von selbst ankommen. Garmin folgt, sobald die Uhr da ist.

Gezählt wird, was gebaut ist. Welche Abnahme noch fehlt, steht bei der [Aufgabe](tasks/todo.md).

## Module

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/module-dunkel.svg">
  <img src="docs/bilder/module-hell.svg" width="100%" alt="Zwölf Module. Justin: Heute, Schlaf, Archiv, Gewohnheiten, Training, Labor. Leandro: Herz und Körper, Tagebuch, Ernährung, Gesundheitsakte. Beide: Zu zweit, Coach. Heute, Schlaf, Archiv, Gewohnheiten und Tagebuch laufen schon.">
</picture>

## Weg der Daten

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/daten-dunkel.svg">
  <img src="docs/bilder/daten-hell.svg" width="100%" alt="Weg der Daten: Bei der Apple Watch sendet das iPhone die Werte selbst, Garmin folgt mit der Uhr. Beides landet in einer Datenbank in der EU, in der jeder nur die eigenen Daten sieht. Die Web-App zeigt sie auf iPhone und PC.">
</picture>

Freigaben sind anfangs aus und gelten einzeln pro Messwert. Die App stellt keine Diagnosen und ersetzt keinen Arzt.

## Lokal starten

Node.js 26 wird gebraucht.

```bash
npm ci
npm run dev
```

`npm run check` führt alle Prüfungen aus. Vor dem ersten Mal braucht es die Testbrowser, der Befehl dazu steht in der [Spezifikation](SPEC.md). Nach dem Abhaken einer Aufgabe zeichnet `node docs/bilder/erzeugen.mjs` Roadmap und Module neu. Hat sich die App verändert, fotografiert `node docs/bilder/aufnahmen.mjs` sie nach `npm run build` für die Bilder oben.

## Dokumente

| Datei | Inhalt |
|---|---|
| [SPEC.md](SPEC.md) | Was wir bauen und woran „fertig“ zu erkennen ist |
| [tasks/plan.md](tasks/plan.md) | Architektur, Bedrohungsanalyse, Risiken |
| [tasks/todo.md](tasks/todo.md) | Alle 61 Aufgaben zum Abhaken |
| [contracts/](contracts/README.md) | Gemeinsames Datenformat |
| [docs/decisions.md](docs/decisions.md) | Entscheidungen mit Begründung, auch Abweichungen von Justins Vorschlag |
| [docs/offene-fragen.md](docs/offene-fragen.md) | Offene und geklärte Fragen |
| [docs/pruefprotokoll-0.6.md](docs/pruefprotokoll-0.6.md) | Vorlage für den Drei-Tage-Vergleich |
| [docs/supabase-einrichten.md](docs/supabase-einrichten.md) | Datenbank anlegen und verbinden |
| [docs/anmeldung-einrichten.md](docs/anmeldung-einrichten.md) | Konten und was bei einem verlorenen Handy zu tun ist |
| [gewicht/anleitung.md](gewicht/anleitung.md) | Gewichts-Tracker einrichten und benutzen |
| [docs/sicherung.md](docs/sicherung.md) | Daten sichern und zurückspielen |
| [CLAUDE.md](CLAUDE.md) | Regeln für die Arbeit mit Claude |

> [!IMPORTANT]
> **Dieses Repo ist öffentlich.** Echte Gesundheitsdaten, Exporte, Fotos, Schlüssel und persönliche Angaben gehören nie hinein. Die App selbst bleibt nur für uns beide.
