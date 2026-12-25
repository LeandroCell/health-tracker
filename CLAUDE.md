# Health Tracker: Regeln für Claude

Lies zuerst `SPEC.md`, `tasks/plan.md`, `tasks/todo.md` und `contracts/README.md`.

## Startsatz für eine Aufgabe

> Lies CLAUDE.md, SPEC.md, tasks/plan.md und tasks/todo.md. Ich bin [Name] und bearbeite Aufgabe [Nummer]. Prüfe zuerst, ob alle Voraussetzungen erfüllt sind. Zeig mir dann einen Plan mit Tests und warte auf mein Okay. Ändere nur meine Ordner.

## Ablauf für jede Aufgabe

1. Prüfen, ob alles unter „Braucht“ fertig und die vorige Stufe bestanden ist.
2. Aktuellen Stand holen, eigenen Branch anlegen: `j/<nr>-<name>` (Justin) oder `l/<nr>-<name>` (Leandro), etwa `l/0.5-empfang`.
3. Erst planen, dann bauen.
4. Automatische Tests, danach Test auf dem iPhone.
5. Pull Request, der andere prüft.
6. Zusammenführen. Justin verwaltet Vercel und stellt online.

## Feste Regeln

- Pro Person nur eine offene Aufgabe.
- Niemand ändert `main` direkt.
- Jeder bleibt in seinen Ordnern.
- `contracts/` und `CLAUDE.md` ändern wir nur gemeinsam.
- Nur Leandro ändert Tabellen, auf Basis geprüfter Vorschläge und nach einer Sicherung.
- **Das Repo ist öffentlich.** Echte Daten, Schlüssel und persönliche Angaben kommen nie hinein, auch nicht in Tests, Screenshots, Issues oder Protokolle.
- Neue Ideen landen in `SPEC.md` unter „Später“ und werden nicht nebenbei gebaut.
- Garmin: Was die Schnittstelle liefert, nutzen wir. Der Rest gilt für Garmin als nicht verfügbar und wird nicht geschätzt.
- Kein Bezahltarif wird aktiviert.
- Keine Diagnosen und keine medizinischen Empfehlungen in Texten der App.

## Ordner

| Zuständig | Ordner |
|---|---|
| Justin | `empfang`, `import`, `shortcuts`, `ui`, `heute`, `schlaf`, `gewicht`, `gewohnheiten`, `training`, `challenges`, `labor`, `widgets` |
| Leandro | `supabase`, `konto`, `garmin`, `diagramme`, `herz`, `tagebuch`, `ernaehrung`, `freigaben`, `coach`, `akte`, `mitteilungen` |
| Gemeinsam | `contracts`, `CLAUDE.md`, `SPEC.md`, `tasks`, `docs`, `.github` |

Ausnahme: `empfang` baut in Aufgabe 0.5 Leandro, ab 1.5 gehört der Ordner Justin. In `tasks/todo.md` hakt jeder seine eigenen Aufgaben ab.

## Beim Prüfen immer testen

Was passiert ohne Internet, ohne Daten, bei doppeltem Senden, bei Zeitumstellung und mit dem Konto des anderen?
