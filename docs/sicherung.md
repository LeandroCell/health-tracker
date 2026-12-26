# Sicherung (Aufgabe 1.9)

Für Leandro. Der Gratis-Tarif von Supabase sichert nicht selbst. Deshalb holt ein Skript einmal pro Woche alle Werte aus `health-echt` und legt sie verschlüsselt auf Leandros PC ab.

- **Enthalten:** Tageswerte, Schlafphasen, Übertragungen, Tagebuch, Gewicht mit Umfängen und Fotos, gewählte Uhr, Uhrzeit der Erinnerung, Gewohnheiten mit ihren Haken, selbst angelegte Lebensmittel, Rezepte, die Einkaufsliste, was gegessen und getrunken wurde mit den Tageszielen, dazu Kennung und E-Mail der Konten. Daten von beiden Personen.
- **Nicht enthalten:** Passwörter der Konten und Schlüssel, weder für den Kurzbefehl noch für den Lesezugang. Nach einem Verlust legt sie jeder neu an. Auch die Geräte für die Erinnerung fehlen, jedes wird neu eingeschaltet.
- **Ohne das Passwort der Sicherung sind die Dateien wertlos, auch für uns.** Es gehört in den Passwortmanager, nicht nur auf diesen PC.

## Einrichten

1. Im Passwortmanager ein zufälliges Passwort mit mindestens 20 Zeichen erzeugen und speichern.
2. In PowerShell im Projektordner starten und die Fragen beantworten. Der Ordner für die Sicherungen liegt außerhalb des Repos, zum Beispiel `C:\Users\<Name>\Documents\Health-Tracker-Sicherungen`.

   ```powershell
   powershell -ExecutionPolicy Bypass -File supabase\sicherung.ps1 einrichten
   ```

   Windows verschlüsselt den Secret Key und das Passwort mit dem Benutzerkonto. Das schützt sie nur so gut wie die Windows-Anmeldung, also den PC sperren.
   Das Skript kopiert sich dabei nach `.health-tracker` im Benutzerordner. Der wöchentliche Lauf nutzt diese Kopie und hängt nicht davon ab, welcher Branch offen ist.
3. Einmal von Hand sichern:

   ```powershell
   powershell -ExecutionPolicy Bypass -File "$HOME\.health-tracker\sicherung.ps1"
   ```

4. Jeden Sonntag um 18 Uhr von selbst sichern. Ist der PC dann aus, holt Windows es nach. Schlägt es fehl, erscheint ein Hinweis auf dem Bildschirm. Einmal ausführen. Die mittlere Zeile entfernt die Zeitzone, sonst verschiebt sich die Uhrzeit im Sommer:

   ```powershell
   $t = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 18:00
   $t.StartBoundary = ([datetime] $t.StartBoundary).ToString("s")
   Register-ScheduledTask -TaskName "Health Tracker Sicherung" -Trigger $t -Action (New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -File `"$HOME\.health-tracker\sicherung.ps1`"") -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)
   ```

**Neu einrichten** (Schritt 2), wenn sich der Secret Key, das Passwort oder das Skript ändert, danach `supabase\sicherung.ps1` auf dem Stand von `main` verwenden. Nach jedem neuen Einrichten eine Sicherung probeweise zurückspielen. Ältere Dateien brauchen weiter das alte Passwort, es bleibt also im Passwortmanager.

## Zurückspielen üben

In `health-test`, einmal vor dem Abhaken von 1.9. Das Skript überschreibt nie etwas und bricht ab, wenn das Ziel schon Daten enthält.

1. `health-test` leeren. **Vorher oben links prüfen, dass wirklich `health-test` ausgewählt ist:**

   `truncate public.daily_metrics, public.sync_runs, public.sleep_segments, public.entries, public.entry_fields, public.weight_profile, public.weight_entries, public.weight_photos, public.settings, public.habits, public.habit_checks, public.foods, public.food_log, public.nutrition_goals, public.recipes, public.recipe_items, public.shopping_items, public.health_values, public.health_requests, public.reminders, public.push_devices;`
2. Zurückspielen, mit Adresse und Secret Key von `health-test`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File supabase\sicherung.ps1 zurueckspielen -Datei "<Pfad zur .sicherung-Datei>"
   ```

   Bricht es mittendrin ab, denselben Befehl mit `-Ergaenzen` wiederholen.
3. Das Skript vergleicht die Anzahl der Zeilen selbst und zeigt sie an. Zusätzlich ein paar Werte im Table Editor ansehen.
4. **Danach `health-test` wieder leeren** wie in Schritt 1, dort sollen keine echten Werte bleiben.

## Im Ernstfall

- **Einzelne Werte in `health-echt` fehlen:** wie oben zurückspielen, mit `-Ergaenzen` und den Angaben von `health-echt`. Vorhandene Werte bleiben unverändert. Achtung: Absichtlich gelöschte Werte kommen dabei zurück. Freigaben stehen nicht in der Sicherung, die schaltet jeder selbst wieder ein.
- **Das ganze Projekt ist weg.** Die Reihenfolge ist wichtig, sonst mischen sich alte und neue Werte:
  1. Neues Projekt anlegen und alle Tabellen erstellen ([supabase-einrichten.md](supabase-einrichten.md), Schritte 1, 2 und 6 bis 21, dazu 22, wenn die Freigaben online sind, nach Schritt 11 zusätzlich `supabase/migrations/20261229000000_gewicht.sql`), aber den Server noch nicht verbinden.
  2. Konten anlegen ([anmeldung-einrichten.md](anmeldung-einrichten.md), Schritte 1 und 2).
  3. Zurückspielen. Das Skript zeigt, welche alte Kennung zu welcher E-Mail gehört.
  4. Kennungen umstellen, für jede Person und in allen achtzehn Tabellen (`daily_metrics`, `health_values`, `health_requests`, `sleep_segments`, `sync_runs`, `entries`, `entry_fields`, `weight_profile`, `weight_entries`, `weight_photos`, `settings`, `habits`, `foods`, `food_log`, `nutrition_goals`, `recipes`, `shopping_items`, `reminders`): `update public.daily_metrics set person_id = '<neu>' where person_id = '<alt>';` Die Haken in `habit_checks` ziehen mit `habits` von selbst um, die Zutaten in `recipe_items` mit `recipes`. `push_devices` nicht umstellen, sondern leeren (`truncate public.push_devices;`): Die Geräte werden neu eingeschaltet.
  5. Erst jetzt den Server verbinden und neue Schlüssel für den Kurzbefehl und den Lesezugang erzeugen.

## Löschen

Alte Sicherungen löscht das Skript nicht, die Seite „Konto“ auch nicht. Löscht jemand dort alle Daten oder steigt aus, müssen auch die Sicherungen weg: alle Dateien löschen, Papierkorb leeren, neu sichern.
