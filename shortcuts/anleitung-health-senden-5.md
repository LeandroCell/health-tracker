# Kurzbefehl „Health senden 5“: der letzte

Er kennt alle 166 Messwerte, die Kurzbefehle aus Health lesen können. Welche er schickt, entscheidet der Server bei jedem Start. Kommt später eine Auswertung dazu, ändern wir nur den Server.

**Status:** Gebaut und automatisch getestet. Der Test auf dem iPhone steht aus.

## Was er schickt

| Wann | Was |
|---|---|
| Sofort, auch mit dem Server von heute | Dasselbe wie „Health senden 4“: Schritte, Ruhepuls, HRV, Schlafdauer |
| Sobald der Empfang für Schlafphasen online ist | Dazu Kern, Tief, REM und Wach mit Uhrzeiten |
| Sobald die Tabelle aus [plan-alle-werte.md](plan-alle-werte.md) steht | Alles andere, etwa Puls, Kalorien, Blutsauerstoff, Handgelenktemperatur |

Trainings, EKG, Gemütszustand, Medikamente und Zeit bei Tageslicht bietet Apple in Kurzbefehlen nicht an. Dafür bleibt der Health-Export.

## Einrichten

1. Die signierte Datei auf dem iPhone öffnen, den Schlüssel aus dem Passwortmanager einfügen und den Kurzbefehl hinzufügen.
2. Einmal von Hand starten. Zugriff auf Health und auf `health-tracker-mein-name.vercel.app` erlauben, dort **Immer erlauben** wählen.
3. In Health auf das Profilbild tippen, dann **Apps > Kurzbefehle**, und alles einschalten, was dort steht.
4. In der Automation für TikTok „Health senden 5“ statt „Health senden 4“ auswählen.
5. „Health senden 4“ erst löschen, wenn der neue drei Tage gelaufen ist.

## Prüfen

- Nach dem ersten Start darf keine Meldung kommen. Nach ein paar Starts stehen die Werte wie bisher in der App.
- Fragt das iPhone später nach Zugriff auf einen weiteren Messwert, hat der Server ihn zum ersten Mal verlangt.

## Datei bauen

```
node shortcuts/health-senden.mjs health-senden.shortcut
```

Danach signieren, ohne Schlüssel darin.
