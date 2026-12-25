# Anmeldung einrichten (Aufgabe 1.3)

Für Leandro. Voraussetzung: Schritt 6 aus [supabase-einrichten.md](supabase-einrichten.md) ist erledigt, Schritt 7 folgt nach dem Anlegen der Konten. Alles zuerst in `health-test`, danach in `health-echt`. Passwörter und Schlüssel gehören in den Passwortmanager, nie in dieses Repo oder in einen Chat.

## 1. Registrierung sperren

Im Dashboard unter Authentication > Sign In / Providers:

- „Allow new users to sign up“: **aus**
- „Allow anonymous sign-ins“: **aus**
- Beim Anbieter „Email“ die Mindestlänge des Passworts festlegen, empfohlen sind **16** Zeichen

## 2. Konten anlegen

Authentication > Users > „Add user“ > „Create new user“, mit „Auto Confirm User“. Jeder tippt sein Passwort selbst ein, am besten zusammen an einem Rechner. Empfohlen ist ein langes, zufälliges Passwort aus dem Passwortmanager. Es darf sonst nirgends benutzt werden. Es ist der einzige Schutz des Kontos.

In `health-test` nur erfundene E-Mail-Adressen verwenden, etwa `a@example.com`.

## 3. Server verbinden

`SUPABASE_PUBLISHABLE_KEY` ist der „Publishable key“ unter Settings > API Keys. Er öffnet keine Daten, gehört aber nicht ins Repo: Mit ihm lassen sich Passwörter direkt bei Supabase ausprobieren, an der App vorbei.

- **Lokal:** in `.env.local` ergänzen, vom Testprojekt.
- **Vercel (Justin):** Die Verbindung zwischen Supabase und Vercel legt die Variable laut Anleitung selbst an. Nachsehen, ob sie für „Production“ und „Preview“ da ist und zum selben Projekt gehört wie `SUPABASE_URL`.

## 4. Prüfen

Die Sperre am echten Projekt, auch an der App vorbei:

`node --env-file=.env.local konto/registrierung-pruefen.mjs`

In `.env.local` steht immer `health-test`. **Für `health-echt` deshalb noch einmal**, in PowerShell mit dessen Adresse und Publishable Key. Die erste Zeile der Ausgabe nennt das geprüfte Projekt:

```powershell
$env:SUPABASE_URL = Read-Host "Adresse von health-echt"; $env:SUPABASE_PUBLISHABLE_KEY = Read-Host "Publishable Key"; node konto/registrierung-pruefen.mjs; Remove-Item Env:SUPABASE_URL, Env:SUPABASE_PUBLISHABLE_KEY
```

Beide Male muss „In Ordnung“ erscheinen. Danach `npm run dev` starten und `http://localhost:3000/anmelden` öffnen: anmelden, abmelden, wieder anmelden. Danach dasselbe online und auf dem iPhone.

## Handy verloren

Auf dem Handy ist das Konto angemeldet, und oft liegt dort auch das Passwort. Deshalb in dieser Reihenfolge, am besten beide zusammen. Leandro sichert zuerst (`docs/sicherung.md`, Schritt 3 unter „Einrichten“), denn wer das Handy hat, kann auch alles löschen.

1. **Neues Passwort setzen.** In PowerShell, mit den Angaben von `health-echt` und der Kennung des Kontos (Authentication > Users):

   ```powershell
   $url = Read-Host "Adresse"; $key = Read-Host "Secret Key"; $id = Read-Host "Kennung des Kontos"; $neu = Read-Host "Neues Passwort"
   Invoke-RestMethod -Method Put -Uri "$url/auth/v1/admin/users/$id" -Headers @{ apikey = $key } -ContentType "application/json" -Body ([Text.Encoding]::UTF8.GetBytes((@{ password = $neu } | ConvertTo-Json))) | Select-Object id, updated_at
   ```

   **Nur weiter, wenn `id` und `updated_at` erscheinen.** Bei einer Fehlermeldung gilt noch das alte Passwort. Danach aufräumen:

   ```powershell
   Clear-Host; Remove-Variable key, neu
   ```
2. **Geräte abmelden und Kurzbefehl sperren.** Im SQL Editor, alles zusammen:

   ```sql
   begin;
   delete from auth.sessions where user_id = '<Kennung des Kontos>';
   update public.ingest_keys set revoked_at = now() where person_id = '<Kennung des Kontos>' and revoked_at is null;
   commit;
   ```
3. **Passwort des E-Mail-Kontos ändern.** Wer das Postfach öffnen kann, kommt darüber womöglich auch in dieses Konto.
4. Auf dem neuen Handy anmelden und unter „Konto“ einen neuen Schlüssel für den Kurzbefehl erstellen.
5. **Eine Stunde nach Schritt 2 noch einmal unter „Konto“ nachsehen** und jeden Schlüssel sperren, den du nicht selbst erstellt hast.

Der Grund für Schritt 5: Ein Gerät, das gerade angemeldet war, kann noch bis zu einer Stunde alles herunterladen oder löschen und Schlüssel erstellen oder sperren. So lange gilt sein Zugriffstoken. Ein so erstellter Schlüssel gälte unbegrenzt. Das Handy zusätzlich über „Wo ist?“ sperren.

## Gut zu wissen

- Ohne Nutzung bleibt ein Gerät 30 Tage angemeldet. „Abmelden“ gilt nur für das Gerät, auf dem man klickt.
- Supabase begrenzt Versuche: 150 Anmeldungen in 5 Minuten. Weil alle Anfragen vom Server kommen, zählt es für beide zusammen. Das reicht für über 40.000 Versuche am Tag, den Schutz vor Raten leisten deshalb vor allem lange Passwörter. Probiert ein Fremder massenhaft Anmeldungen, könnte das auch euch abmelden.
- **Bremse gegen Raten:** In der Firewall von Vercel gilt seit dem 25.12.2026 eine Begrenzung für jede Anfrage mit `POST`, außer an `/api/ingest`: 30 in 10 Minuten je IP-Adresse, danach Antwort 429. Nur `/anmelden` zu begrenzen reicht nicht, die Anmeldung lässt sich über jede Seite abschicken. Auch Speichern im Tagebuch zählt mit, und im selben WLAN zählen beide zusammen. Der Gratis-Tarif erlaubt genau eine solche Regel. Eine neue Adresse, die viele Anfragen mit `POST` bekommt, muss dort zusätzlich ausgenommen werden.
- Neue Seiten mit persönlichen Daten rufen als Erstes `requirePerson()` aus `konto/sitzung.ts` auf.
