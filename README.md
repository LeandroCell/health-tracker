<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/titel-dunkel.webp">
  <img src="docs/bilder/titel-hell.webp" width="100%" alt="Health Tracker. Zwei Uhren, eine App. Drei Ansichten der App mit erfundenen Werten: In der Mitte zeigt eine leuchtende grüne Form die Erholung „Gut“, Grund: länger geschlafen, ruhigerer Puls. Links stehen Schlaf 8:10 Stunden, Ruhepuls 51 und HRV 62 Millisekunden. Rechts eine orange Form mit „Niedrig“, Grund: kürzer geschlafen, schnellerer Puls.">
</picture>

Unsere Uhren sammeln viele Zahlen. Diese App erklärt, was sie bedeuten, und verbindet sie mit Training, Essen und Alltag. Wir bauen sie für genau zwei Personen: Justin mit Apple Watch und Leandro mit Garmin. Zusätzliche Kosten: 0&nbsp;€.

**[Roadmap](#roadmap)** · **[Module](#module)** · **[Aufgaben](tasks/todo.md)** · **[Spezifikation](SPEC.md)** · **[Entscheidungen](docs/decisions.md)**

## Das läuft schon

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/funktionen-dunkel.webp">
  <img src="docs/bilder/funktionen-hell.webp" width="100%" alt="Vier Funktionen. Erholung: Gut, Normal oder Niedrig, immer mit dem Grund dazu. Tagebuch: Stimmung, Energie, Stress, Koffein und eigene Felder. Atemübung: ruhige Minuten, die danach im Tagebuch stehen. Automatik: Die Uhr misst, das iPhone sendet beim Öffnen einer App, die App erklärt die Werte.">
</picture>

- **Erholung:** Schlaf, Ruhepuls und HRV ziehen je an einer Seite der Form. Verglichen wird mit deinen letzten 30 Tagen, los geht es nach 14.
- **Hinweis:** Liegen mehrere Werte am selben Tag weit außerhalb deines üblichen Bereichs, steht das in „Heute“. Ohne Diagnose.
- **Gewicht:** Täglich wiegen in ein paar Sekunden, dazu Fotos und Umfänge. Die Linie bleibt ruhig, auch wenn die Waage schwankt. Fotos verschlüsselt der Server, bevor er sie speichert.
- **Schlaf:** Dauer, Regelmäßigkeit und Schlafkonto, Nacht für Nacht.
- **Automatik:** Der Kurzbefehl fragt den Server, was fehlt, und holt bis zu sieben Tage von selbst nach.
- **Deine Daten:** Alles lässt sich herunterladen oder löschen. Eine verschlüsselte Sicherung läuft jede Woche.
- **Auf dem Home-Bildschirm:** Die Web-App startet wie eine normale App, in Hell und Dunkel.

Alle Werte in den Bildern sind erfunden.

## Roadmap

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/roadmap-dunkel.svg">
  <img src="docs/bilder/roadmap-hell.svg" width="100%" alt="Roadmap mit zehn Stufen: 0 Techniktest, 1 Fundament, 2 Schlaf, Herz und Archiv, 3 Tagebuch und Gewohnheiten, 4 Training, 5 Ernährung, 6 Zu zweit, 7 Claude als Coach, 8 Labor und Gesundheitsakte, 9 Ausbau. Der Fortschritt steht in tasks/todo.md.">
</picture>

**Als Nächstes:** das gemeinsame Datenformat beschließen, die Schlafphasen empfangen und sieben Tage ohne Zutun durchlaufen. Garmin kommt dazu, sobald die Uhr da ist.

Gezählt wird, was gebaut ist. Welche Abnahme noch fehlt, steht bei der [Aufgabe](tasks/todo.md).

## Module

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/module-dunkel.svg">
  <img src="docs/bilder/module-hell.svg" width="100%" alt="Zwölf Module. Justin: Heute, Schlaf, Archiv, Gewohnheiten, Training, Labor. Leandro: Herz und Körper, Tagebuch, Ernährung, Gesundheitsakte. Beide: Zu zweit, Coach. Heute und Tagebuch laufen schon.">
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

`npm run check` führt alle Prüfungen aus. Vor dem ersten Mal braucht es die Testbrowser, der Befehl dazu steht in der [Spezifikation](SPEC.md). Nach dem Abhaken einer Aufgabe zeichnet `node docs/bilder/erzeugen.mjs` Roadmap und Module neu.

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
