# Gewicht: einrichten

Der Tracker liegt in der App unter Trends > Gewicht. Jedes Konto hat eigene Werte, Fotos und ein eigenes Profil.

## 1. Tabellen anlegen (Leandro)

Am besten **vor dem Zusammenführen**: Das neue Sicherungsskript erwartet die Tabellen und bricht ohne sie ab.

1. Mit dem bisherigen Skript eine Sicherung machen, siehe [docs/sicherung.md](../docs/sicherung.md).
2. [supabase/migrations/20261229000000_gewicht.sql](../supabase/migrations/20261229000000_gewicht.sql) im SQL-Editor ausführen, erst in `health-test`, dann in `health-echt`.

Bis dahin zeigt die Seite: „Der Gewichtstracker ist noch nicht eingerichtet.“ Der Rest der App läuft normal weiter.

## 2. Schlüssel für die Fotos (Justin)

Der Server verschlüsselt jedes Foto, bevor es in die Datenbank geht. Dieser Befehl erzeugt einen Schlüssel und legt ihn in die Zwischenablage, ohne ihn anzuzeigen:

```powershell
$b = New-Object byte[] 32; $r = [Security.Cryptography.RandomNumberGenerator]::Create(); $r.GetBytes($b); [Convert]::ToBase64String($b) | Set-Clipboard
```

1. **Zuerst im Passwortmanager speichern.** Geht der Schlüssel verloren, sind alle Fotos verloren, auch die in der Sicherung.
2. In Vercel beim Projekt unter Settings > Environment Variables als `FOTO_SCHLUESSEL` eintragen, als „Sensitive“, für Production.
3. Den Befehl noch einmal ausführen und den zweiten Schlüssel für Preview eintragen.
4. Neu veröffentlichen, erst dann gilt er.

Der Schlüssel darf sich danach nicht mehr ändern. Ohne ihn lassen sich Messungen speichern, aber keine Fotos.

## 3. Alte Messungen übernehmen (Justin)

1. Trends > Gewicht öffnen, bevor dort ein Profil gespeichert ist.
2. „Datei mit alten Messungen laden“ antippen und die Datei auswählen. Sie enthält persönliche Fotos und kommt nie ins Repo.
3. Mit dem Original vergleichen. Das Original bleibt in Betrieb, bis alles stimmt.

Bricht das Laden ab, dieselbe Datei noch einmal wählen. Doppelt entsteht dabei nichts.

## 4. Jeden Tag wiegen

Der Tracker ersetzt eine eigene Gewichts-App: Auf + tippen, Zahl eingeben, speichern. Fotos und Umfänge sind eingeklappt.

Ab elf Messungen, bei denen nur das Gewicht steht, ändert sich die Anzeige:

- Das Diagramm bekommt die Zeiträume Monat, 3 Monate und Alles. Bei vielen Werten zeigt die Linie den Schnitt der Tage ringsum, jede Messung ist ein zarter Punkt.
- Tempo und Prognose rechnen über mindestens vier Wochen, weil das Gewicht von Tag zu Tag schwankt.
- Im Protokoll stehen zuerst die letzten sieben Tage und alle Messungen mit Fotos oder Umfängen, der Rest auf Knopfdruck.

## Was anders ist als im Original

- Umfänge schätzt kein Claude mehr aus Fotos, das würde Geld kosten. Von Hand eintragen geht.
- Größe, Alter und Ziel fragt die Seite beim ersten Öffnen ab.
- Ohne eingetragene Umfänge stehen dort Striche. Das Körperfett kommt dann nur aus BMI und Alter.
- Die Formeln für Körperfett und Grundumsatz gelten wie im Original für Männer.
- Texte zu einzelnen Fotos und ein Trainingstipp sind weg.
