# Kurzbefehl „Health senden“, neue Fassung (Aufgabe 1.7)

Der Kurzbefehl fragt bei jedem Start zuerst den Server, was fehlt, und erledigt dann eine Sache:

| Was fehlt | Was er schickt |
|---|---|
| Die letzte Nacht (5 bis 14 Uhr) | Den Schlaf von heute. Nach einer Stunde noch einmal, falls man weitergeschlafen hat |
| Gestern | Schritte, Ruhepuls, HRV und Schlaf. Nach drei Stunden noch einmal, falls die Uhr spät überträgt |
| Ein Tag in den letzten sieben | Denselben Umfang, einmal |
| Nichts | Nichts, er ist sofort fertig |

Fehlen mehrere Dinge, kommen sie bei den nächsten Starts dran. Ältere Tage holt der Import unter Trends > Archiv.

**Status:** Gebaut und automatisch getestet. Der Test auf dem iPhone steht aus.

## Einrichten

Voraussetzung: Dieser Stand ist online, sonst kennt der Server die Frage noch nicht.

1. Die signierte Datei auf dem iPhone öffnen, den Schlüssel aus dem Passwortmanager einfügen und den Kurzbefehl hinzufügen.
2. Einmal von Hand starten. Zugriff auf Health und auf `health-tracker-mein-name.vercel.app` erlauben, dort **Immer erlauben** wählen.
3. Beim neuen Kurzbefehl den Auslöser **App > Wird geöffnet** einrichten wie in [anleitung-0.6.md](anleitung-0.6.md), Schritt 4.
4. Beim alten Kurzbefehl den Auslöser ausschalten. Erst löschen, wenn der neue drei Tage gelaufen ist.

## Prüfen

- Mehrmals starten: Danach stehen in der App die letzte Nacht und die letzten sieben Tage.
- Einen Tag Flugmodus: Am nächsten Tag füllt sich die Lücke von selbst.
- Drei Tage ohne Zutun.

Meldungen stehen in [anleitung-0.6.md](anleitung-0.6.md), Schritt 3. Hat die Uhr in der gefragten Zeit keinen Schlaf gemessen, kann iOS eine Meldung zeigen. Der Rest ist dann schon gesendet.

## Datei bauen

```
node shortcuts/health-senden.mjs health-senden.shortcut
```

Danach signieren, ohne Schlüssel darin.
