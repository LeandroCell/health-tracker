# Kurzbefehl „Health senden“ (Aufgabe 0.6)

Der Kurzbefehl schickt Schritte, Ruhepuls, HRV und Schlaf von gestern an unsere Datenbank. Einmal eingerichtet, läuft er von selbst.

**Status:** Senden und automatischer Start laufen auf dem iPhone. Die Berechnung der Schritte wurde nach dem ersten Vergleich korrigiert. Seitdem sind zwei von drei Tagen bestanden, der dritte Vergleich steht noch aus.

**Der Schlüssel ist geheim.** Er gehört in den Passwortmanager und in den Kurzbefehl, nie ins Repo, in einen Chat oder in ein Gespräch mit Claude. Den Kurzbefehl danach nicht mehr teilen, denn der Schlüssel steht darin.

## 1. Schlüssel erzeugen (Justin, am PC)

In einem eigenen PowerShell-Fenster im Projektordner:

```powershell
node supabase/neuer-schluessel.mjs
```

- Die Zeile mit `ht_…` in den Passwortmanager kopieren.
- Nur die Zeile mit `insert into …` an Leandro schicken. Sie ist nicht geheim.
- Das Fenster schließen.

## 2. Schlüssel eintragen (Leandro)

Die `insert`-Zeile im Projekt `health-echt` im SQL Editor ausführen.

## 3. Kurzbefehl hinzufügen (Justin, am iPhone)

1. Die signierte Datei öffnen, den Schlüssel einfügen, wenn das iPhone danach fragt, und den Kurzbefehl hinzufügen.
2. Einmal bei entsperrtem iPhone starten. Den Zugriff auf Health erlauben und beim Senden an `health-tracker-mein-name.vercel.app` **Immer erlauben** wählen.
3. Keine Meldung heißt: Es hat geklappt.

| Meldung | Ursache |
|---|---|
| Nicht angenommen: Schlüssel fehlt oder ist ungültig | Dahinter stehen Länge und Prüfsumme des Schlüssels. Richtig sind 46 Zeichen, und die Prüfsumme beginnt wie die in der `insert`-Zeile. Weicht etwas ab, den Schlüssel im ersten Textfeld neu einfügen. Stimmt beides, fehlt Schritt 2 |
| Ein Wert wurde abgelehnt | Der Empfang hält einen Wert für unmöglich |
| Keine Internetverbindung | Später noch einmal starten |
| Keine Daten oder kein Zugriff bei Schlaf | Keine Schlafdaten in den letzten drei Tagen, oder die Berechtigung fehlt. Die anderen drei Werte sind schon gesendet |

## 4. Automatisch starten (Justin, am iPhone)

**Ab iOS 27** steckt der Auslöser im Kurzbefehl selbst:

1. Den Kurzbefehl gedrückt halten und **Bearbeiten** wählen. Erscheint ein Feld zum Beschreiben, oben rechts noch einmal auf **Bearbeiten** tippen.
2. Den Auslöser **App** hinzufügen, eine täglich genutzte App wählen, dazu **Wird geöffnet**.
3. Über den kleinen Pfeil neben dem Auslöser prüfen, dass die Automation an ist.
4. Zum Testen dort die Benachrichtigung einschalten und die App öffnen. Danach wieder ausschalten.

In dieser Ansicht steht der Schlüssel im Klartext, also keinen Screenshot davon machen.

**Bis iOS 26:** Kurzbefehle > Automation > **+** > **App**, dann **Wird geöffnet**, **Sofort ausführen** und den Kurzbefehl wählen.

Die App muss man selbst öffnen, dann ist das iPhone entsperrt. Bei gesperrtem iPhone sind Health-Daten nicht lesbar. Mehrmals senden schadet nicht: Der neue Wert ersetzt den alten.

In 0.6 kommt nur der Vortag. Wird die App einen ganzen Tag nicht geöffnet, fehlt dieser Tag. Das Nachholen von sieben Tagen kommt in 1.7.

## 5. Drei Tage vergleichen (beide)

Leandro liest die Werte im SQL Editor von `health-echt` und sieht dabei Justins echte Zahlen:

```sql
select day, metric, value from public.daily_metrics where source = 'apple' order by day, metric;
```

Verglichen wird nach dem [Prüfprotokoll](../docs/pruefprotokoll-0.6.md), ausgefüllt außerhalb des Repos. Dazu einmal testen:

- Im Flugmodus starten: Es erscheint ein Fehler. Danach mit Internet noch einmal starten.
- Zweimal hintereinander starten: Die Abfrage zeigt weiter nur einen Eintrag je Tag und Messwert.

## Datei bauen

```
node shortcuts/health-senden.mjs health-senden.shortcut
```

Vor dem Import muss die Datei signiert werden, ohne Schlüssel darin. Das Skript lässt das Feld leer.
