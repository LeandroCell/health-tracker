# Kurzbefehl „Health lesen“ (Aufgabe 0.4)

Der Kurzbefehl zeigt Schritte, Ruhepuls, HRV und Schlaf von gestern auf dem iPhone an. Er sendet nichts.

**Status:** Die fertige Datei läuft auf dem iPhone. Der Vergleich mit Health für einen Tag passt, der Weg von Hand ist nicht getestet. Die Namen der Aktionen können je nach iOS-Version leicht abweichen. Heißt etwas anders, tragen wir den richtigen Namen hier nach.

**Echte Werte bleiben auf dem iPhone.** Ins Repo kommt nur „stimmt“ oder „weicht ab“.

## Schneller Weg: fertige Datei

[health-lesen.mjs](health-lesen.mjs) baut denselben Kurzbefehl als Datei:

```
node shortcuts/health-lesen.mjs health-lesen.shortcut
```

Das iPhone nimmt nur signierte Dateien an. Die Datei muss deshalb vor dem Import signiert werden. Schlüssel und echte Werte kommen nie hinein. Klappt der Import nicht, geht es von Hand weiter wie unten beschrieben.

**Bleibt er beim Laden stehen oder meldet „keinen Zugriff“,** fehlt eine Berechtigung. Unter Einstellungen > Datenschutz & Sicherheit > Health > Kurzbefehle alle vier Werte zum Lesen erlauben, auch Schlaf.

## Von Hand: Vorbereiten

1. App „Kurzbefehle“ öffnen, oben auf **+** tippen, den Namen **Health lesen** vergeben.
2. Das iPhone bleibt beim Testen entsperrt. Bei gesperrtem iPhone sind Health-Daten nicht lesbar.
3. Beim ersten Start fragt iOS für jeden Messwert, ob der Kurzbefehl ihn lesen darf. Alle vier erlauben.

## Teil 1: Zeitraum

| Nr. | Aktion | Einstellung |
|---|---|---|
| 1 | Datum | Aktuelles Datum |
| 2 | Datum anpassen | Tagesbeginn von „Datum“ |
| 3 | Variable setzen | Name `Heute` |
| 4 | Datum anpassen | 1 Tag von `Heute` abziehen |
| 5 | Variable setzen | Name `Gestern` |

## Teil 2: Schritte

| Nr. | Aktion | Einstellung |
|---|---|---|
| 6 | Health-Messungen suchen | Typ ist **Schritte**, Startdatum liegt zwischen `Gestern` und `Heute`, **Quelle ist** Apple Watch. Gruppieren nach **Tag**, Fehlende auffüllen **aus**, Sortieren nach Startdatum, älteste zuerst |
| 7 | Objekt aus Liste abrufen | Erstes Objekt |
| 8 | Variable setzen | Name `Schritte` |
| 9 | Ergebnis anzeigen | `Schritte` |

**Jetzt testen,** bevor es weitergeht. Vergleichen mit Health > Entdecken > Aktivität > Schritte > Ansicht „T“ > gestern.

- Höchstens 2 % Unterschied: stimmt.
- Deutlich zu hoch: iPhone und Watch zählen doppelt. Der Test auf dem iPhone hat das bestätigt. Dann fehlt in Aktion 6 der Filter **Quelle ist** Apple Watch. Die fertige Datei summiert beide Geräte getrennt und nimmt den höheren Wert.

## Teil 3: Ruhepuls und HRV

Die Anzeige aus Aktion 9 löschen, sie kommt am Ende wieder.

| Nr. | Aktion | Einstellung |
|---|---|---|
| 9 | Health-Messungen suchen | Typ ist **Ruheherzfrequenz**, Startdatum liegt zwischen `Gestern` und `Heute`. Ohne Gruppierung, ohne Limit |
| 10 | Statistik berechnen | Durchschnitt |
| 11 | Variable setzen | Name `Ruhepuls` |
| 12 | Health-Messungen suchen | Typ ist **Herzfrequenzvariabilität**, sonst wie Aktion 9 |
| 13 | Statistik berechnen | Durchschnitt |
| 14 | Variable setzen | Name `HRV` |

## Teil 4: Schlaf

Schlaf zählt zum Tag des Aufwachens. Der Schlaf von gestern beginnt also meist schon vorgestern Abend. Wir nehmen alles, was zwischen vorgestern 18 Uhr und gestern 18 Uhr beginnt.

| Nr. | Aktion | Einstellung |
|---|---|---|
| 15 | Datum anpassen | 6 Stunden von `Gestern` abziehen |
| 16 | Variable setzen | Name `Schlaf von` |
| 17 | Datum anpassen | 6 Stunden von `Heute` abziehen |
| 18 | Variable setzen | Name `Schlaf bis` |
| 19 | Health-Messungen suchen | Typ ist **Schlaf**, Startdatum liegt zwischen `Schlaf von` und `Schlaf bis`, **Quelle ist** Apple Watch. Ohne Gruppierung, ohne Limit |
| 20 | Mit jedem wiederholen | Ergebnis aus Aktion 19 |
| 21 | ↳ Wenn | **Wert** von „Objekt wiederholen“ ist nicht `Wach` |
| 22 | ↳ ↳ Zeit zwischen Daten abrufen | Von **Startdatum** bis **Enddatum** von „Objekt wiederholen“, in **Sekunden** |
| 23 | ↳ ↳ Zu Variable hinzufügen | Name `Schlafsekunden` |
| 24 | Statistik berechnen | Nach dem Ende der Wiederholung: Summe von `Schlafsekunden` |
| 25 | Berechnen | Ergebnis ÷ 60 |
| 26 | Zahl runden | Auf Einerstelle |
| 27 | Variable setzen | Name `Schlaf` |

**Falls Aktion 19 nichts findet:** Ein Projekt berichtet, dass „liegt zwischen“ bei Schlaf keine Treffer liefert. Dann den Filter auf „liegt in den letzten 3 Tagen“ stellen und das Zeitfenster in der Schleife prüfen, so wie in der fertigen Datei.

**Einmal kontrollieren:** Vor Aktion 21 kurz „Ergebnis anzeigen“ mit dem **Wert** einfügen und nach einigen Durchläufen abbrechen. Heißt die Wachphase dort nicht `Wach`, den angezeigten Namen in Aktion 21 eintragen. Taucht `Im Bett` auf, auch das ausschließen, sonst zählt die Zeit doppelt. Danach die Anzeige wieder löschen.

## Teil 5: Anzeige

| Nr. | Aktion | Einstellung |
|---|---|---|
| 28 | Text | `Schritte`, `Ruhepuls`, `HRV` und `Schlaf` untereinander, jeweils mit Namen davor |
| 29 | Ergebnis anzeigen | Text aus Aktion 28 |

## Vergleichen

Immer die Tagesansicht „T“ für gestern in der App „Health“. Grenzen wie im [Prüfprotokoll zu 0.6](../docs/pruefprotokoll-0.6.md).

| Messwert | Vergleich in Health | Erlaubte Abweichung | Ergebnis |
|---|---|---|---|
| Schritte | Summe des Tages | höchstens 2 % | stimmt |
| Ruhepuls | Tageswert | höchstens 1 Schlag | stimmt |
| HRV | Durchschnitt des Tages. Die Ansicht „T“ zeigt nur den Bereich | höchstens 1 ms | am Diagramm abgeschätzt, genau prüfen in 0.6 |
| Schlaf | Schlafdauer, nicht „Zeit im Bett“ | höchstens 5 Minuten | stimmt |

0.4 ist fertig, wenn alle vier Werte erscheinen und Schritte nicht doppelt zählen. Fehlt ein Wert, planen wir ihn über den Komplettexport ein.

## Grundlage

Erfahrungsberichte widersprechen sich, ob „Gruppieren nach Tag“ doppelte Schritte von iPhone und Watch entfernt. Der Test auf dem iPhone zeigt: Es entfernt sie nicht. Der gebaute Kurzbefehl zählt deshalb alle Schritte der Uhr und die vom iPhone nur dann, wenn die Uhr 60 Sekunden davor und danach nichts gemessen hat.

- [Health-Daten per Kurzbefehl (DEV Community)](https://dev.to/rudratosh/apple-wont-give-you-an-api-for-your-health-data-a-free-shortcut-will-heres-the-whole-pipeline-1j9k): Werte der Schlafphasen, Filter nach Quelle, gesperrtes iPhone
- [Quellen für Health-Daten (health-mcp)](https://github.com/Airbloomer/health-mcp/blob/main/docs/sources.md): Tagessummen über die Gruppierung nach Tag
