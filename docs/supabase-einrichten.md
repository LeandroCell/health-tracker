# Supabase einrichten (Aufgaben 0.3, 0.5 und 1.2)

Für Leandro. Passwörter und Schlüssel gehören in den Passwortmanager, nie in dieses Repo, in einen Chat oder in ein Gespräch mit Claude.

## 1. Zwei Projekte anlegen (0.3)

Auf [supabase.com/dashboard](https://supabase.com/dashboard) anmelden und zweimal „New project“ wählen:

| Einstellung | Testprojekt | Echte Daten |
|---|---|---|
| Name | `health-test` | `health-echt` |
| Tarif | Free | Free |
| Region | **Central EU (Frankfurt)** | **Central EU (Frankfurt)** |
| Data API | eingeschaltet | eingeschaltet |
| Passwort der Datenbank | erzeugen lassen und speichern | ein anderes erzeugen und speichern |

Nicht die allgemeine Region „Europe“ nehmen: Dazu gehören auch London und Zürich, also Orte außerhalb der EU. Die Region lässt sich später nicht ändern.

## 2. Tabellen anlegen (0.5)

In **beiden** Projekten: SQL Editor öffnen, den ganzen Inhalt von `supabase/migrations/20261222000000_empfang_stufe_0.sql` einfügen, „Run“.

Der SQL Editor vermerkt das nicht in der Liste der Migrationen. Falls wir später auf `supabase db push` umsteigen, tragen wir vorher jede so ausgeführte Datei nach:
`supabase migration repair --status applied 20261222000000 20261223000000 20261224000000 20261225000000 20261226000000 20261227000000 20261228000000 20261229000000 20261230000000 20261231000000 20270101000000 20270102000000 20270103000000`

## 3. Server verbinden

`SUPABASE_URL` ist die Adresse des Projekts in der Form `https://….supabase.co`, **ohne** `/rest/v1` am Ende.

Unter Settings > API Keys einen **Secret Key** anlegen. Er umgeht alle Zugriffsregeln und darf nur auf den Server. Supabase zeigt zuerst nur den Anfang: vor dem Kopieren auf das Augen-Symbol klicken. Vollständig sind es rund 41 Zeichen.

- **Lokal:** `.env.example` nach `.env.local` kopieren, Werte des Testprojekts eintragen.
- **Vercel (Justin):** `SUPABASE_URL` und `SUPABASE_SECRET_KEY` als geheime Variablen anlegen. „Preview“ bekommt das Testprojekt, „Production“ das Projekt mit echten Daten. Am besten zusammen an einem Rechner eintragen, statt Schlüssel zu verschicken. Danach neu veröffentlichen.

## 4. Schlüssel für den Kurzbefehl

**Mit Konto und nach Schritt 8:** auf der Seite „Konto“ erstellen und sperren. Der Rest dieses Schritts gilt nur vorher oder ohne Konto.

Wer sendet, erzeugt seinen Schlüssel selbst. Sobald es Konten gibt (1.3), immer mit der Kennung des eigenen Kontos aus Authentication > Users, sonst erscheinen die Werte in keinem Konto:

`node supabase/neuer-schluessel.mjs <Kennung des Kontos>`

In Stufe 0 gibt es noch keine Konten, dort entfällt die Kennung.

Der Schlüssel bleibt bei dieser Person. An Leandro geht nur die `insert`-Zeile, sie enthält die Prüfsumme und ist nicht geheim. Er führt sie im SQL Editor aus.

**Ersatz für einen verlorenen oder gesperrten Schlüssel:** Immer die bisherige Person-Kennung mitgeben, sonst entsteht eine neue Person und die alten Werte bleiben zurück. Sie steht in `select person_id, created_at, revoked_at from public.ingest_keys;`

`node supabase/neuer-schluessel.mjs <bisherige Person-Kennung>`

Sperren: `update public.ingest_keys set revoked_at = now() where key_hash = '…';`

## 5. Ausprobieren

Mit einem Schlüssel aus dem Testprojekt. In einem Fenster `npm run dev`, in einem zweiten (PowerShell):

```powershell
$key = Read-Host "Schlüssel"
curl.exe -i -H "Authorization: Bearer $key" -H "Content-Type: application/json" --data-binary "@contracts/fixtures/ingest-request.json" http://localhost:3000/api/ingest
```

Erwartet: `200` und `"acceptedCount":4`. Beim zweiten Mal bleiben es vier Zeilen in `daily_metrics`. Mit falschem Schlüssel: `401`.

## 6. Zugriffsrechte (1.2)

**Vorher sichern**, falls in `health-echt` schon echte Werte liegen: im Table Editor `daily_metrics`, `sync_runs` und `ingest_keys` als CSV exportieren und außerhalb des Repos ablegen.

Zuerst in `health-test`, danach in `health-echt`: SQL Editor öffnen, den ganzen Inhalt von `supabase/migrations/20261223000000_zugriffsrechte_stufe_1.sql` einfügen, „Run“. Bestehende Werte und Schlüssel bleiben unverändert, der Empfang läuft weiter.

Kontrolle, erwartet werden drei Zeilen mit `SELECT` und `{authenticated}`:

```sql
select tablename, cmd, roles from pg_policies where schemaname = 'public' order by tablename;
```

## 7. Anmeldung ohne Code (1.3)

Ab hier schützt nur noch das Passwort.

Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20261224000000_anmeldung_ohne_code.sql` im SQL Editor ausführen.

Kontrolle, erwartet werden `select auth.uid();` und nur bei `authenticated` ein `true`:

```sql
select prosrc, has_function_privilege('authenticated', oid, 'execute') as authenticated, has_function_privilege('anon', oid, 'execute') as anon from pg_proc where proname = 'current_person';
```

Außerdem unter Authentication > Multi-Factor nachsehen: „Limit duration of AAL1 sessions“ muss **aus** sein. Sonst meldet Supabase Konten, die noch eine Code-App haben, nach kurzer Zeit ab.

## 8. Schlüssel in der App verwalten (1.6)

**Vor dem Zusammenführen der App**, sonst zeigt die Seite „Konto“ nur eine Störung. Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20261225000000_schluessel_verwalten.sql` im SQL Editor ausführen.

Kontrolle, erwartet werden drei Zeilen mit `INSERT`, `SELECT` und `UPDATE`:

```sql
select cmd, roles from pg_policies where tablename = 'ingest_keys' order by cmd;
```

Danach erstellt und sperrt jeder seine Schlüssel auf der Seite „Konto“. `supabase/neuer-schluessel.mjs` braucht nur noch, wer ohne Konto testet.

Der Schlüssel aus Stufe 0 gehört seit dem 25.12.2026 zu Justins Konto, siehe „Nach Stufe 0“.

## 9. Herunterladen und Löschen (2.6)

**Vor dem Zusammenführen der App**, sonst melden „Daten herunterladen“ und „Endgültig löschen“ nur einen Fehler. Die übrige Seite läuft weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20261226000000_export_und_loeschen.sql` im SQL Editor ausführen. Es löscht nichts, es erlaubt nur das Löschen eigener Zeilen. Außerdem ersetzt es `save_ingest`, damit Löschen und Senden sich nicht überschneiden.

Kontrolle, erwartet werden vier Zeilen mit `{authenticated}`:

```sql
select tablename, roles from pg_policies where schemaname = 'public' and cmd = 'DELETE' order by tablename;
```

**Werte aus Stufe 0** gehören seit dem 25.12.2026 zu Justins Konto. Herunterladen und Löschen erfassen sie damit auch.

**Jede neue Tabelle mit persönlichen Daten** gehört in `export_my_data()` und `delete_my_data()`. Fehlt sie dort, scheitert `tests/unit/zugriffsrechte.test.ts`.

## 10. Tagebuch (3.1)

**Erst wenn Justin den Tabellen zugestimmt hat, und vor dem Zusammenführen der App**, sonst zeigt die Seite „Tagebuch“ nur eine Störung. Die übrige App läuft weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20261227000000_tagebuch.sql` im SQL Editor ausführen. Es ändert keine vorhandenen Werte.

Kontrolle, erwartet werden acht Zeilen, vier je Tabelle, alle mit `{authenticated}`:

```sql
select tablename, cmd, roles from pg_policies where tablename in ('entries', 'entry_fields') order by tablename, cmd;
```

**Danach die Sicherung neu einrichten** (`docs/sicherung.md`, Schritt 2). Der wöchentliche Lauf nutzt eine Kopie des Skripts, die alte Kopie kennt das Tagebuch nicht und ließe es stillschweigend aus.

## 11. Atemübung und Meditation (3.5)

**Erst wenn Justin den zwei neuen Spalten zugestimmt hat, und vor dem Zusammenführen der App**, sonst zeigt die Seite „Tagebuch“ nur eine Störung. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20261228000000_atemuebung.sql` im SQL Editor ausführen. Es ändert keine vorhandenen Einträge.

Kontrolle, erwartet werden vier Zeilen, je Spalte einmal `INSERT` und einmal `UPDATE`:

```sql
select column_name, privilege_type from information_schema.column_privileges
where table_name = 'entries' and grantee = 'authenticated' and column_name like '%_minutes' and privilege_type in ('INSERT', 'UPDATE') order by 1, 2;
```

Die Sicherung nimmt die Spalten von selbst mit und muss nicht neu eingerichtet werden.

## 12. Schlafphasen (1.5, Teil 2)

**In beiden Projekten am 25.12.2026 ausgeführt, nicht noch einmal ausführen.** Bei neuen Projekten, bevor die App Phasen annimmt. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20261230000000_schlafphasen.sql` im SQL Editor ausführen. Supabase warnt vor einer „destructive operation“: Gemeint ist die alte Fassung von `save_ingest`, die sofort durch die neue ersetzt wird. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `5`, `true`, `false`, `false`:

```sql
select pronargs, has_function_privilege('service_role', oid, 'execute') as server,
  has_function_privilege('authenticated', oid, 'execute') as konto, has_function_privilege('anon', oid, 'execute') as offen
from pg_proc where proname = 'save_ingest';
```

## 13. Lesezugang (1.12)

**In beiden Projekten am 25.12.2026 ausgeführt, nicht noch einmal ausführen.** Bei neuen Projekten vor dem Veröffentlichen der App, sonst zeigt die Seite „Konto“ nur eine Störung. Vorher sichern (`docs/sicherung.md`). Den ganzen Inhalt von `supabase/migrations/20261231000000_lesezugang.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `true`, `false`, `false`, `true`, `4`:

```sql
select has_function_privilege('service_role', oid, 'execute') as server,
  has_function_privilege('authenticated', oid, 'execute') as konto, has_function_privilege('anon', oid, 'execute') as offen,
  (select relrowsecurity from pg_class where oid = 'public.read_keys'::regclass) as regeln,
  (select count(*) from pg_policies where tablename = 'read_keys') as anzahl
from pg_proc where proname = 'read_values';
```

Die Sicherung lässt Leseschlüssel absichtlich aus und muss nicht neu eingerichtet werden.

## 14. Gewählte Uhr (1.13)

**In beiden Projekten am 25.12.2026 ausgeführt, nicht noch einmal ausführen.** Bei neuen Projekten vor dem Veröffentlichen der App, sonst zeigen „Konto“, „Schlaf“ und „Herz und Körper“ nur eine Störung, ohne Übertragung auch „Heute“. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270101000000_uhr.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `true`, `4`, `true`, `true`:

```sql
select (select relrowsecurity from pg_class where oid = 'public.settings'::regclass) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'settings') as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.settings%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.settings%' as loeschen;
```

Danach die Sicherung auf dem PC neu einrichten, sonst fehlt darin die gewählte Uhr.

## 15. Gewohnheiten (3.2)

**In beiden Projekten am 25.12.2026 ausgeführt, nicht noch einmal ausführen.** Vor dem Veröffentlichen der App, sonst lässt sich die Seite „Gewohnheiten“ nicht laden. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270102000000_gewohnheiten.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `2`, `7`, `true`, `true`, `true`, `false`:

```sql
select (select count(*) from pg_class where oid in ('public.habits'::regclass, 'public.habit_checks'::regclass) and relrowsecurity) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in ('habits', 'habit_checks')) as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.habit_checks%public.settings%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.habit_checks%public.settings%' as loeschen,
  has_function_privilege('authenticated', 'public.my_habits()', 'execute') as konto,
  has_function_privilege('anon', 'public.my_habits()', 'execute') as offen;
```

Danach die Sicherung auf dem PC neu einrichten, sonst fehlen darin die Gewohnheiten.

## 16. Erinnerung (3.3)

**In `health-test` und `health-echt` am 25.12.2026 ausgeführt, nicht noch einmal ausführen.** In einem neuen Projekt vor dem Veröffentlichen der App, sonst lässt sich die Seite „Konto“ nicht anzeigen, sobald `MITTEILUNGEN_SCHLUESSEL` eingetragen ist (`mitteilungen/anleitung.md`). Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270103000000_mitteilungen.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `2`, `7`, `true`, `true`, `true`, `false`:

```sql
select (select count(*) from pg_class where oid in ('public.reminders'::regclass, 'public.push_devices'::regclass) and relrowsecurity) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in ('reminders', 'push_devices')) as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.push_devices%public.settings%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.push_devices%public.settings%' as loeschen,
  has_function_privilege('service_role', 'public.take_due_reminders(timestamptz)', 'execute') as server,
  has_function_privilege('authenticated', 'public.take_due_reminders(timestamptz)', 'execute') as konto;
```

Danach die Sicherung auf dem PC neu einrichten, sonst fehlt darin die Uhrzeit der Erinnerung. Die Geräte bleiben absichtlich draußen.

## 17. Eigene Lebensmittel (5.1)

**In `health-test` und `health-echt` am 25.12.2026 ausgeführt, nicht noch einmal ausführen.** In einem neuen Projekt vor dem Veröffentlichen der App, sonst lässt sich die Seite „Ernährung“ nicht laden. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270104000000_lebensmittel.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `true`, `4`, `true`, `true`, `false`:

```sql
select (select relrowsecurity from pg_class where oid = 'public.foods'::regclass) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'foods') as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.foods%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.foods%' as loeschen,
  has_column_privilege('authenticated', 'public.foods', 'person_id', 'insert') or has_column_privilege('authenticated', 'public.foods', 'person_id', 'update') as person;
```

Danach die Sicherung auf dem PC neu einrichten, sonst fehlen darin die eigenen Lebensmittel.

## 18. Alle Messwerte (1.5, Teil 3)

**In `health-test` und `health-echt` am 26.12.2026 ausgeführt, nicht noch einmal ausführen.** In einem neuen Projekt vor dem Veröffentlichen der App. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270105000000_alle_werte.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `2`, `4`, `true`, `true`, `true`, `false`, `false`:

```sql
select (select count(*) from pg_class where oid in ('public.health_values'::regclass, 'public.health_requests'::regclass) and relrowsecurity) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in ('health_values', 'health_requests')) as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.health_values%public.foods%public.settings%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.health_values%public.foods%public.settings%' as loeschen,
  has_function_privilege('service_role', 'public.save_health_values(text, text, text, date, text, jsonb)', 'execute') as server,
  has_function_privilege('authenticated', 'public.save_health_values(text, text, text, date, text, jsonb)', 'execute') as konto,
  has_table_privilege('anon', 'public.health_values', 'select') as offen;
```

Danach die Sicherung auf dem PC neu einrichten, sonst fehlen darin die neuen Werte.

## 19. Lesezugang auf alles (Ergänzung zu 1.12)

**Am 26.12.2026 in `health-test` und `health-echt` ausgeführt und kontrolliert.** Nicht noch einmal ausführen. Vor dem Veröffentlichen der App, sonst antwortet der Lesezugang mit einer Störung. Die jetzige App läuft vorher und nachher weiter und gibt bis dahin nichts Zusätzliches heraus. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270106000000_lesezugang_alles.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `true`, `true`, `false`, `false`:

```sql
select pg_get_functiondef(oid) like '%public.entries%public.habit_checks%public.foods%public.reminders%' as alles,
  has_function_privilege('service_role', oid, 'execute') as server,
  has_function_privilege('authenticated', oid, 'execute') as konto, has_function_privilege('anon', oid, 'execute') as offen
from pg_proc where proname = 'read_values';
```

Neue Tabellen gibt es nicht, die Sicherung bleibt, wie sie ist.

## 20. Tagesprotokoll und Ziele (5.2)

**Am 26.12.2026 in `health-test` und `health-echt` ausgeführt und kontrolliert.** Nicht noch einmal ausführen. Nach der Datei aus Abschnitt 19 und vor dem Veröffentlichen der App, sonst antwortet der Lesezugang mit einer Störung, und die Seite „Ernährung“ lässt sich nicht laden. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270107000000_tagesprotokoll.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `2`, `8`, `true`, `true`, `true`, `false`:

```sql
select (select count(*) from pg_class where oid in ('public.food_log'::regclass, 'public.nutrition_goals'::regclass) and relrowsecurity) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in ('food_log', 'nutrition_goals')) as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.health_values%public.food_log%public.nutrition_goals%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.health_values%public.food_log%public.nutrition_goals%' as loeschen,
  pg_get_functiondef('public.read_values(text, date, date)'::regprocedure) like '%public.health_values%public.food_log%public.nutrition_goals%' as lesezugang,
  has_column_privilege('authenticated', 'public.food_log', 'person_id', 'insert') or has_column_privilege('authenticated', 'public.food_log', 'person_id', 'update')
    or has_column_privilege('authenticated', 'public.nutrition_goals', 'person_id', 'insert') or has_column_privilege('authenticated', 'public.nutrition_goals', 'person_id', 'update') as person;
```

Danach die Sicherung auf dem PC neu einrichten, sonst fehlen darin das Tagesprotokoll und die Ziele.

## 21. Trainings (4.2)

**Am 26.12.2026 in `health-test` und `health-echt` ausgeführt und kontrolliert.** Nicht noch einmal ausführen, nur den letzten Block, siehe unten. Erst nach der Datei aus Abschnitt 20 und vor dem Veröffentlichen der App. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270110000000_trainings.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `true`, `3`, `true`, `true`, `false`:

```sql
select (select relrowsecurity from pg_class where oid = 'public.workouts'::regclass) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'workouts') as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.food_log%public.workouts%public.nutrition_goals%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.food_log%public.workouts%public.nutrition_goals%' as loeschen,
  has_column_privilege('authenticated', 'public.workouts', 'person_id', 'insert') or has_column_privilege('authenticated', 'public.workouts', 'name', 'update') as zu_viel;
```

**Reihenfolge:** Die Datei ergänzt „Herunterladen“ und „Löschen“ und lässt alles andere stehen, auch die Rezepte aus 5.3. Die Dateien zu Rezepten und Freigaben legen beide Funktionen dagegen ganz neu an. Läuft eine davon erst nach dieser Datei, fehlen dort die Trainings. Dann den letzten Block ab `do $do$` noch einmal ausführen und die Kontrolle wiederholen.

Danach die Sicherung auf dem PC neu einrichten, sonst fehlen darin die Trainings.

## 22. Rezepte und Einkaufsliste (5.3)

**Am 26.12.2026 in `health-test` ausgeführt und kontrolliert, in `health-echt` noch nicht.** In `health-test` nicht noch einmal ausführen. Nach der Datei aus Abschnitt 20 und vor dem Veröffentlichen der App, sonst antwortet der Lesezugang mit einer Störung, und die Seite „Ernährung“ lässt sich nicht laden. Die jetzige App läuft vorher und nachher weiter. Vorher sichern (`docs/sicherung.md`). Zuerst in `health-test`, danach in `health-echt`: den ganzen Inhalt von `supabase/migrations/20270108000000_rezepte.sql` im SQL Editor ausführen. Gespeicherte Werte ändert die Datei nicht.

Kontrolle, erwartet wird genau eine Zeile mit `3`, `12`, `true`, `true`, `true`, `true`, `true`, `false`:

```sql
select (select count(*) from pg_class where oid in ('public.recipes'::regclass, 'public.recipe_items'::regclass, 'public.shopping_items'::regclass) and relrowsecurity) as regeln,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in ('recipes', 'recipe_items', 'shopping_items')) as anzahl,
  pg_get_functiondef('public.export_my_data()'::regprocedure) like '%public.nutrition_goals%public.recipes%public.recipe_items%public.shopping_items%' as herunterladen,
  pg_get_functiondef('public.delete_my_data()'::regprocedure) like '%public.recipe_items%public.recipes%public.shopping_items%' as loeschen,
  pg_get_functiondef('public.read_values(text, date, date)'::regprocedure) like '%public.nutrition_goals%public.recipe_items%public.recipes%public.shopping_items%' as lesezugang,
  has_function_privilege('authenticated', 'public.save_recipe(uuid, text, integer, jsonb)', 'execute') and not has_function_privilege('anon', 'public.save_recipe(uuid, text, integer, jsonb)', 'execute') as speichern,
  exists (select from information_schema.columns where table_schema = 'public' and table_name = 'food_log' and column_name = 'recipe_log') as protokoll,
  has_column_privilege('authenticated', 'public.recipes', 'person_id', 'insert') or has_column_privilege('authenticated', 'public.recipes', 'person_id', 'update')
    or has_column_privilege('authenticated', 'public.recipe_items', 'person_id', 'insert') or has_column_privilege('authenticated', 'public.recipe_items', 'person_id', 'update')
    or has_column_privilege('authenticated', 'public.shopping_items', 'person_id', 'insert') or has_column_privilege('authenticated', 'public.shopping_items', 'person_id', 'update') as person;
```

**In `health-echt` läuft diese Datei nach den Trainings aus Abschnitt 21.** Sie legt „Herunterladen“ und „Löschen“ neu an, deshalb danach den letzten Block von `20270110000000_trainings.sql` ab `do $do$` noch einmal ausführen und beide Kontrollen prüfen.

Danach die Sicherung auf dem PC neu einrichten, sonst fehlen darin die Rezepte und die Einkaufsliste.

## Nach Stufe 0

**Erledigt am 25.12.2026 in `health-echt`.** Justins Schlüssel, die Werte und die Übertragungen aus Stufe 0 gehören jetzt zu Justins Konto. Sie wurden übernommen und nicht gelöscht.

**In `health-echt` nie `truncate` ausführen.** Dort liegen ab jetzt echte Werte. Der Löschbefehl, der hier stand, ist deshalb entfernt.

Kontrolle, jede Zeile muss die richtige E-Mail zeigen:

`select left(k.key_hash, 8) as schluessel, k.revoked_at, u.email from public.ingest_keys k left join auth.users u on u.id = k.person_id;`

Neue Schlüssel entstehen auf der Seite „Konto“ und gehören dort von Anfang an zum richtigen Konto.
