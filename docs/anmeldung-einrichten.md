# Anmeldung einrichten (Aufgabe 1.3)

Für Leandro. Voraussetzung: Schritt 6 aus [supabase-einrichten.md](supabase-einrichten.md) ist erledigt. Alles zuerst in `health-test`, danach in `health-echt`. Passwörter und Schlüssel gehören in den Passwortmanager, nie in dieses Repo oder in einen Chat.

## 1. Registrierung sperren

Im Dashboard unter Authentication > Sign In / Providers:

- „Allow new users to sign up“: **aus**
- „Allow anonymous sign-ins“: **aus**
- Beim Anbieter „Email“ die Mindestlänge des Passworts auf **16** setzen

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

Danach `npm run dev` starten und `http://localhost:3000/anmelden` öffnen: anmelden, Code-App einrichten, abmelden, mit Code wieder anmelden.

**Die Code-App gleich beim ersten Anmelden einrichten.** Bis dahin könnte das jemand mit dem Passwort tun und das Konto übernehmen.

## Handy verloren

Leandro löscht die Code-App des Kontos im SQL Editor. Beim nächsten Anmelden richtet die Person eine neue ein:

`delete from auth.mfa_factors where user_id = '<Kennung des Kontos>';`

Danach alle Geräte abmelden: `delete from auth.sessions where user_id = '<Kennung des Kontos>';`

## Gut zu wissen

- Ohne Nutzung bleibt ein Gerät 30 Tage angemeldet. „Abmelden“ gilt nur für das Gerät, auf dem man klickt.
- Supabase begrenzt Versuche: 150 Anmeldungen in 5 Minuten, 15 Codes pro Minute. Weil alle Anfragen vom Server kommen, zählt es für beide zusammen. Den Schutz vor Raten leisten deshalb vor allem lange Passwörter.
- Neue Seiten mit persönlichen Daten rufen als Erstes `requirePerson()` aus `konto/sitzung.ts` auf.
