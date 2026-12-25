# Erinnerung: einrichten (Justin)

Vorher muss Leandro die Tabellen anlegen ([docs/supabase-einrichten.md](../docs/supabase-einrichten.md), Schritt 16).

## Zwei Werte für Vercel

Jeder Befehl erzeugt einen Wert in PowerShell und legt ihn in die Zwischenablage, ohne ihn anzuzeigen. In keine Datei kopieren, auch nicht in `.env.local` im Repo-Ordner.

- `MITTEILUNGEN_SCHLUESSEL`, damit weist sich der Server bei Apple, Google und Co. aus:
  `node -e "process.stdout.write(require('crypto').generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({format:'der',type:'pkcs8'}).toString('base64'))" | Set-Clipboard`
- `CRON_SECRET`, damit nur Vercel alle 15 Minuten die Erinnerungen auslösen kann:
  `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | Set-Clipboard`

1. Einen Befehl ausführen, in Vercel unter Settings > Environment Variables einfügen, als „Sensitive“, für Production. Dann den zweiten.
2. Für Preview beide Befehle noch einmal ausführen und eigene Werte eintragen, nie dieselben wie in Production.
3. Neu veröffentlichen, erst dann gelten sie. Ohne `MITTEILUNGEN_SCHLUESSEL` fehlt der Abschnitt „Erinnerung“ auf der Seite „Konto“.
4. In der Vorschau läuft der Zeitplan erst, wenn man ihn einschaltet: Projekt > Observability > Schedules > „erinnerungen“. Nach dem Test wieder ausschalten: Der kostenlose Tarif erlaubt 5.000 Läufe im Monat, Production braucht davon knapp 3.000. Sind sie verbraucht, fallen auch die echten Erinnerungen aus.

**Einen neuen `MITTEILUNGEN_SCHLUESSEL` nur im Notfall.** Danach erreicht der Server kein bisheriges Gerät mehr. Jeder muss die Erinnerung auf jedem Gerät aus- und wieder einschalten. Ein neues `CRON_SECRET` ist dagegen jederzeit möglich.

## Auf dem iPhone testen

1. Die App über Safari > Teilen > „Zum Home-Bildschirm“ anlegen und von dort öffnen. In Safari selbst geht es nicht.
2. Konto > Erinnerung > „Auf diesem Gerät erinnern“ einschalten und Mitteilungen erlauben.
3. „Testmitteilung schicken“, iPhone sperren: Dort steht nur „Zeit für deinen Eintrag“, keine Werte. Antippen öffnet das Tagebuch.
4. Uhrzeit auf in 5 Minuten stellen, heute nichts ins Tagebuch schreiben. Das geht nur an einem Tag, an dem noch keine Erinnerung kam. Die Erinnerung kommt bis zu 30 Minuten nach der Uhrzeit. Mit einem Eintrag kommt am selben Tag keine Erinnerung.
5. Ausschalten: Danach kommt keine Erinnerung mehr.
