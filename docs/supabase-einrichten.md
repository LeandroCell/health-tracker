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

Der SQL Editor vermerkt das nicht in der Liste der Migrationen. Bevor wir in 1.2 auf `supabase db push` umsteigen, tragen wir es nach:
`supabase migration repair --status applied 20261222000000`

## 3. Server verbinden

`SUPABASE_URL` ist die Adresse des Projekts in der Form `https://….supabase.co`, **ohne** `/rest/v1` am Ende.

Unter Settings > API Keys einen **Secret Key** anlegen. Er umgeht alle Zugriffsregeln und darf nur auf den Server. Supabase zeigt zuerst nur den Anfang: vor dem Kopieren auf das Augen-Symbol klicken. Vollständig sind es rund 41 Zeichen.

- **Lokal:** `.env.example` nach `.env.local` kopieren, Werte des Testprojekts eintragen.
- **Vercel (Justin):** `SUPABASE_URL` und `SUPABASE_SECRET_KEY` als geheime Variablen anlegen. „Preview“ bekommt das Testprojekt, „Production“ das Projekt mit echten Daten. Am besten zusammen an einem Rechner eintragen, statt Schlüssel zu verschicken. Danach neu veröffentlichen.

## 4. Schlüssel für den Kurzbefehl

Wer sendet, erzeugt seinen Schlüssel selbst:

`node supabase/neuer-schluessel.mjs`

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

Zuerst in `health-test`, danach in `health-echt`: SQL Editor öffnen, den ganzen Inhalt von `supabase/migrations/20261223000000_zugriffsrechte_stufe_1.sql` einfügen, „Run“. Bestehende Werte und Schlüssel bleiben unverändert, der Empfang läuft weiter.

Kontrolle, erwartet werden drei Zeilen mit `SELECT` und `{authenticated}`:

```sql
select tablename, cmd, roles from pg_policies where schemaname = 'public' order by tablename;
```

## Nach Stufe 0

**Nur einmal, sobald Stufe 0 bestanden ist.** Der Befehl löscht alle Werte ohne Rückfrage. Danach in `health-echt` nie wieder ausführen.

Testdaten in beiden Projekten löschen: `truncate public.daily_metrics, public.sync_runs, public.sleep_segments;`

Schlüssel aus Stufe 0 gehören zu einer frei erzeugten Person. Damit die Werte im richtigen Konto landen, bekommt der Schlüssel dessen Kennung (Authentication > Users). Der Kurzbefehl bleibt dabei gleich:

`update public.ingest_keys set person_id = '<Kennung des Kontos>' where key_hash = '…';`
