<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/titel-dunkel.svg">
  <img src="docs/bilder/titel-hell.svg" width="100%" alt="Health Tracker. Zwei Uhren, eine App. Darunter ein Entwurf der Heute-Ansicht mit erfundenen Werten: Erholung gut, Schlaf 7 Stunden 40, Ruhepuls 54, HRV 62 Millisekunden.">
</picture>

Unsere Uhren sammeln viele Zahlen. Diese App erklärt, was sie bedeuten, und verbindet sie mit Training, Essen und Alltag. Wir bauen sie für genau zwei Personen: Justin mit Apple Watch und Leandro mit Garmin. Zusätzliche Kosten: 0&nbsp;€.

**[Aufgaben](tasks/todo.md)** · **[Spezifikation](SPEC.md)** · **[Plan](tasks/plan.md)** · **[Entscheidungen](docs/decisions.md)**

## Roadmap

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/roadmap-dunkel.svg">
  <img src="docs/bilder/roadmap-hell.svg" width="100%" alt="Roadmap mit zehn Stufen: 0 Techniktest, 1 Fundament, 2 Schlaf, Herz und Archiv, 3 Tagebuch und Gewohnheiten, 4 Training, 5 Ernährung, 6 Zu zweit, 7 Claude als Coach, 8 Labor und Gesundheitsakte, 9 Ausbau. Der Fortschritt steht in tasks/todo.md.">
</picture>

Jede Stufe endet mit einer Prüfung. Erst wenn sie bestanden ist, beginnt die nächste. Bisher steht die leere Web-App, als Nächstes testen wir den Weg der Daten von der Uhr in die Datenbank.

## Module

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/module-dunkel.svg">
  <img src="docs/bilder/module-hell.svg" width="100%" alt="Zwölf geplante Module. Justin: Heute, Schlaf, Archiv, Gewohnheiten, Training, Labor. Leandro: Herz und Körper, Tagebuch, Ernährung, Gesundheitsakte. Beide: Zu zweit, Coach.">
</picture>

## Weg der Daten

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bilder/daten-dunkel.svg">
  <img src="docs/bilder/daten-hell.svg" width="100%" alt="Geplanter Weg der Daten: Bei der Apple Watch sendet ein Kurzbefehl, bei der Garmin holt der Server ab. Beides landet in einer Datenbank in der EU, die Web-App zeigt es auf iPhone und PC.">
</picture>

Freigaben sind anfangs aus und gelten einzeln pro Messwert. Die App stellt keine Diagnosen und ersetzt keinen Arzt.

## Lokal starten

Node.js 26 wird gebraucht.

```bash
npm ci
npm run dev
```

`npm run check` führt alle Prüfungen aus. Vor dem ersten Mal braucht es die Testbrowser, der Befehl dazu steht in der [Spezifikation](SPEC.md). Nach dem Abhaken einer Aufgabe zeichnet `node docs/bilder/erzeugen.mjs` die Grafiken neu.

## Dokumente

| Datei | Inhalt |
|---|---|
| [SPEC.md](SPEC.md) | Was wir bauen und woran „fertig“ zu erkennen ist |
| [tasks/plan.md](tasks/plan.md) | Architektur, Bedrohungsanalyse, Risiken |
| [tasks/todo.md](tasks/todo.md) | Alle 59 Aufgaben zum Abhaken |
| [contracts/](contracts/README.md) | Gemeinsames Datenformat |
| [docs/decisions.md](docs/decisions.md) | Entscheidungen mit Begründung, auch Abweichungen von Justins Vorschlag |
| [docs/offene-fragen.md](docs/offene-fragen.md) | Offene und geklärte Fragen |
| [docs/pruefprotokoll-0.6.md](docs/pruefprotokoll-0.6.md) | Vorlage für den Drei-Tage-Vergleich |
| [docs/supabase-einrichten.md](docs/supabase-einrichten.md) | Datenbank anlegen und verbinden |
| [docs/anmeldung-einrichten.md](docs/anmeldung-einrichten.md) | Konten, Code-App und was bei einem verlorenen Handy zu tun ist |
| [docs/sicherung.md](docs/sicherung.md) | Daten sichern und zurückspielen |
| [CLAUDE.md](CLAUDE.md) | Regeln für die Arbeit mit Claude |

> [!IMPORTANT]
> **Dieses Repo ist öffentlich.** Echte Gesundheitsdaten, Exporte, Fotos, Schlüssel und persönliche Angaben gehören nie hinein. Die App selbst bleibt nur für uns beide.
