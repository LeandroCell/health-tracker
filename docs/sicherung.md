# Sicherung (Aufgabe 1.9)

Für Leandro. Der Gratis-Tarif von Supabase sichert nicht selbst. Deshalb holt ein Skript einmal pro Woche alle Werte aus `health-echt` und legt sie verschlüsselt auf Leandros PC ab.

- **Enthalten:** Tageswerte, Schlafphasen, Übertragungen, dazu Kennung und E-Mail der Konten. Daten von beiden Personen.
- **Nicht enthalten:** Passwörter, Code-Apps und Schlüssel für den Kurzbefehl. Nach einem Verlust legt sie jeder neu an.
- **Ohne das Passwort der Sicherung sind die Dateien wertlos, auch für uns.** Es gehört in den Passwortmanager, nicht nur auf diesen PC.

## Einrichten

1. Im Passwortmanager ein zufälliges Passwort mit mindestens 20 Zeichen erzeugen und speichern.
2. In PowerShell im Projektordner starten und die Fragen beantworten. Der Ordner für die Sicherungen liegt außerhalb des Repos, zum Beispiel `C:\Users\<Name>\Documents\Health-Tracker-Sicherungen`.

   ```powershell
   powershell -ExecutionPolicy Bypass -File supabase\sicherung.ps1 einrichten
   ```

   Windows verschlüsselt den Secret Key und das Passwort mit dem Benutzerkonto. Das schützt sie nur so gut wie die Windows-Anmeldung, also den PC sperren.
3. Einmal von Hand sichern:

   ```powershell
   powershell -ExecutionPolicy Bypass -File supabase\sicherung.ps1
   ```

4. Jeden Sonntag um 18 Uhr von selbst sichern. Ist der PC dann aus, holt Windows es nach. Schlägt es fehl, erscheint ein Hinweis auf dem Bildschirm. Im Projektordner ausführen:

   ```powershell
   Register-ScheduledTask -TaskName "Health Tracker Sicherung" -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 18:00) -Action (New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -File `"$PWD\supabase\sicherung.ps1`"") -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)
   ```

   Der Projektordner muss dafür auf einem Branch stehen, der `supabase\sicherung.ps1` enthält.

## Zurückspielen üben

In `health-test`, einmal vor dem Abhaken von 1.9. Das Skript überschreibt nie etwas und bricht ab, wenn das Ziel schon Daten enthält.

1. `health-test` leeren. **Vorher oben links prüfen, dass wirklich `health-test` ausgewählt ist:**

   `truncate public.daily_metrics, public.sync_runs, public.sleep_segments;`
2. Zurückspielen, mit Adresse und Secret Key von `health-test`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File supabase\sicherung.ps1 zurueckspielen -Datei "<Pfad zur .sicherung-Datei>"
   ```

3. Das Skript vergleicht die Anzahl der Zeilen selbst und zeigt sie an. Zusätzlich ein paar Werte im Table Editor ansehen.
4. **Danach `health-test` wieder leeren** wie in Schritt 1, dort sollen keine echten Werte bleiben.

## Im Ernstfall

- **Einzelne Werte in `health-echt` fehlen:** wie oben zurückspielen, mit `-Ergaenzen` und den Angaben von `health-echt`. Vorhandene Werte bleiben unverändert. Achtung: Absichtlich gelöschte Werte kommen dabei zurück.
- **Das ganze Projekt ist weg:** neues Projekt nach [supabase-einrichten.md](supabase-einrichten.md) anlegen und zurückspielen. Neue Konten haben neue Kennungen. Das Skript zeigt, welche alte Kennung zu welcher E-Mail gehört. In allen drei Tabellen umstellen: `update public.daily_metrics set person_id = '<neu>' where person_id = '<alt>';`, ebenso `sleep_segments` und `sync_runs`.

## Löschen

Alte Sicherungen löscht das Skript nicht. Löscht jemand seine Daten oder steigt aus, müssen auch die Sicherungen weg: alle Dateien löschen, Papierkorb leeren, neu sichern.
