# Anmeldung einrichten (Aufgabe 1.3)

Für Leandro. Voraussetzung: Schritt 6 aus [supabase-einrichten.md](supabase-einrichten.md) ist erledigt. Alles zuerst in `health-test`, danach in `health-echt`. Passwörter und Schlüssel gehören in den Passwortmanager, nie in dieses Repo oder in einen Chat.

## 1. Registrierung sperren

Im Dashboard unter Authentication > Sign In / Providers:

- „Allow new users to sign up“: **aus**
- „Allow anonymous sign-ins“: **aus**
- Beim Anbieter „Email“ die Mindestlänge des Passworts festlegen, empfohlen sind **16** Zeichen

Die Code-App (TOTP) ist bei Supabase kostenlos und von Anfang an eingeschaltet.

## 2. Konten anlegen

Authentication > Users > „Add user“ > „Create new user“, mit „Auto Confirm User“. Jeder tippt sein Passwort selbst ein, am besten zusammen an einem Rechner. Ein zufälliges Passwort aus dem Passwortmanager nehmen.

In `health-test` nur erfundene E-Mail-Adressen verwenden, etwa `a@example.com`.

## 3. Server verbinden

`SUPABASE_PUBLISHABLE_KEY` ist der „Publishable key“ unter Settings > API Keys. Er ist nicht geheim.

- **Lokal:** in `.env.local` ergänzen, vom Testprojekt.
- **Vercel (Justin):** Die Verbindung zwischen Supabase und Vercel legt die Variable laut Anleitung selbst an. Nachsehen, ob sie für „Production“ und „Preview“ da ist und zum selben Projekt gehört wie `SUPABASE_URL`.

## 4. Prüfen

Die Sperre am echten Projekt, auch an der App vorbei:

`node --env-file=.env.local konto/registrierung-pruefen.mjs`

In `.env.local` steht immer `health-test`. **Für `health-echt` deshalb noch einmal**, in PowerShell mit dessen Adresse und Publishable Key. Die erste Zeile der Ausgabe nennt das geprüfte Projekt:

```powershell
$env:SUPABASE_URL = Read-Host "Adresse von health-echt"; $env:SUPABASE_PUBLISHABLE_KEY = Read-Host "Publishable Key"; node konto/registrierung-pruefen.mjs; Remove-Item Env:SUPABASE_URL, Env:SUPABASE_PUBLISHABLE_KEY
```

Beide Male muss „In Ordnung“ erscheinen. Danach `npm run dev` starten und `http://localhost:3000/anmelden` öffnen: anmelden, Code-App einrichten, abmelden, mit Code wieder anmelden. Dasselbe mehrmals auf der Vorschau bei Vercel: Dort könnten Anfordern und Prüfen des Codes von verschiedenen Servern kommen, was Supabase ablehnen kann. Lokal zeigt sich das nicht.

**Die Code-App gleich beim ersten Anmelden einrichten.** Bis dahin könnte das jemand mit dem Passwort tun und das Konto übernehmen.

## Handy verloren

Auf dem Handy liegen oft Passwort **und** Code-App. Wer nur die Code-App löscht, lässt einen Finder mit dem Passwort eine eigene einrichten. Deshalb in dieser Reihenfolge, am besten beide zusammen:

1. **Neues Passwort setzen.** In PowerShell, mit den Angaben von `health-echt` und der Kennung des Kontos (Authentication > Users):

   ```powershell
   $url = Read-Host "Adresse"; $key = Read-Host "Secret Key"; $id = Read-Host "Kennung des Kontos"; $neu = Read-Host "Neues Passwort"
   Invoke-RestMethod -Method Put -Uri "$url/auth/v1/admin/users/$id" -Headers @{ apikey = $key } -ContentType "application/json" -Body (@{ password = $neu } | ConvertTo-Json) | Select-Object id, updated_at
   Clear-Host; Remove-Variable key, neu
   ```
2. **Geräte abmelden, Code-App löschen und Kurzbefehl sperren.** Im SQL Editor, alles zusammen:

   ```sql
   begin;
   delete from auth.sessions where user_id = '<Kennung des Kontos>';
   delete from auth.mfa_factors where user_id = '<Kennung des Kontos>';
   update public.ingest_keys set revoked_at = now() where person_id = '<Kennung des Kontos>' and revoked_at is null;
   commit;
   ```
3. **Sofort neu anmelden** und die Code-App auf dem neuen Handy einrichten. Danach einen neuen Schlüssel für den Kurzbefehl erzeugen.

Ein Gerät, das gerade angemeldet war, kann noch bis zu einer Stunde lesen. So lange gilt sein Zugriffstoken. Das Handy zusätzlich über „Wo ist?“ sperren.

## Gut zu wissen

- Ohne Nutzung bleibt ein Gerät 30 Tage angemeldet. „Abmelden“ gilt nur für das Gerät, auf dem man klickt.
- Supabase begrenzt Versuche: 150 Anmeldungen in 5 Minuten, 15 Codes pro Minute. Weil alle Anfragen vom Server kommen, zählt es für beide zusammen. Den Schutz vor Raten leisten deshalb vor allem lange Passwörter. Probiert ein Fremder massenhaft Anmeldungen, könnte das auch euch abmelden. Kommt das vor, begrenzt Justin `/anmelden` in der Firewall von Vercel.
- Neue Seiten mit persönlichen Daten rufen als Erstes `requirePerson()` aus `konto/sitzung.ts` auf.
