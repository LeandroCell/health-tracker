# Umsetzungsplan: Health Tracker für zwei

**Status:** Freigegeben von beiden am 22.12.2026. Quelle: [SPEC.md](../SPEC.md). Aufgaben: [todo.md](todo.md).

## Stufen

Jede Stufe endet mit einer Prüfung. Erst wenn sie bestanden ist, beginnt die nächste. Nur 4 und 5 laufen gleichzeitig.

| Stufe | Justin | Leandro |
|---|---|---|
| 0 Techniktest | GitHub, Vercel, Kurzbefehl | Datenbank und Empfang |
| 1 Fundament | App-Gerüst, Übertragung, Heute | Rechte, Anmeldung, Sicherung, Garmin |
| 2 Schlaf, Herz, Archiv | Import alter Daten, Schlaf, Weight Tracker | Diagramme, Herz und Körper, Export und Löschen |
| 3 Tagebuch, Gewohnheiten | Ziele, Morgenbericht | Eingabe, Mitteilungen |
| 4 Training / 5 Ernährung | Pläne, Sätze, Fortschritt | Barcode, Makros, Rezepte |
| 6 Zu zweit | Angriffstest, Challenges | Freigaben, Vergleich |
| 7 Coach | Anweisungen, Kontrollfragen | Connector, Schalter |
| 8 Labor, Gesundheitsakte | Zusammenhänge, Experimente | Blutwerte, PDF für den Arzt |
| 9 Ausbau | Jahresrückblick, Widgets | Erfolge, Daten für Widgets |

**Stand 22.12.2026:** Stufe 0 läuft, 0.1, 0.2, 0.3, 0.5 und 0.7 sind erledigt. Den Fortschritt jeder Stufe zeigt das [README](../README.md).

Es gibt bewusst keine Termine. Nach Stufe 1 schätzen wir den Rest anhand der gebrauchten Zeit.

### Stufe 0 und 1: was wartet worauf

```
0.1 ─┬─ 0.2 ─┬─ 0.7 ── 1.4 (App-Gerüst)
     │       └─┐
     ├─ 0.3 ── 0.5 ─┐
     └─ 0.4 ─────── 0.6 ── 1.1 ── 1.2 ─┬─ 1.3
                                       ├─ 1.5
                                       └─ 1.9
1.3 + 1.4 → 1.6    1.5 + 1.6 → 1.7    1.4 + 1.5 → 1.8
1.7 + 1.8 + 1.9 → 1.10 (Probebetrieb)
1.6 → 1.11 (Garmin, hält keine Stufe auf)
```

Das größte Risiko steht vorn: Liefert der Kurzbefehl keine richtigen Werte, merken wir es vor allem anderen.

## Architektur

```
iPhone-Kurzbefehl ──POST /api/ingest──┐
                                      ▼
Garmin Connect ◄──holt täglich── Server (Vercel) ──► Supabase (EU)
                                      ▲                 ▲
Web-App (iPhone, PC) ─────────────────┴── Anmeldung ────┘
```

- **Ein Eingang für Messwerte von außen.** Der Empfang prüft Schlüssel, Form und Wertebereich. Dahinter gelten Daten als geprüft. Format: [`contracts/`](../contracts/README.md).
- **Rechte in der Datenbank.** Row Level Security (Zugriffsregeln je Tabellenzeile) trennt die Konten. Ein Fehler in der Oberfläche zeigt dann trotzdem keine fremden Daten.
- **Empfang und Garmin-Abruf laufen ohne angemeldete Person.** Sie umgehen diese Regeln je nach Umsetzung und müssen die Person selbst fest setzen. Dafür sind eigene Tests nötig.
- **Ein Ausgang für eigene Programme.** `GET /api/read` gibt mit einem eigenen Leseschlüssel alle Daten dieser Person heraus und ändert keine. Schlüssel prüfen, zählen und lesen passiert in einer Funktion der Datenbank. **Regel für neue Tabellen und Spalten:** Sie gehören in `read_values` und in den Vertrag, oder mit Grund in die Ausnahmeliste in `tests/unit/lesezugang.test.ts`. Vorher ist der Test rot.
- **Eindeutigkeit statt Zählung.** Ein zweites Senden überschreibt denselben Datensatz.
- **Garmin-Zugang.** Der Schlüssel gilt höchstens ein Jahr und wird gegen ein Zugriffstoken mit 24 Stunden Laufzeit getauscht. Das Token holt der Server bei jedem täglichen Lauf neu.

### Technik (bestätigt am 22.12.2026)

| Wahl | Grund | Alternative |
|---|---|---|
| Next.js mit TypeScript | Oberfläche und Server in einem Projekt, läuft auf Vercel ohne Zusatzaufwand | Vite und eigene Funktionen: mehr Handarbeit |
| Vitest | Schnelle Tests der Rechenregeln | – |
| Playwright | Klickt Abläufe wie ein Nutzer durch. Ersetzt den Test auf dem echten iPhone nicht | – |

Vor jeder neuen Bibliothek prüfen wir die Lizenz.

### Gestaltung

Der Entwurf im Vorschlag zeigt fünf Bereiche: Heute, Trends, +, Labor, Wir. Karten auf hellgrauem Grund, eine Aussage pro Karte, Zahlen rechtsbündig, Bewertung als Wort („Gut“) und nicht nur als Farbe. Die endgültige Richtung legen wir vor Aufgabe 1.4 fest. Der Weight Tracker behält sein Aussehen.

## Bedrohungsanalyse

Schützenswert sind die Gesundheitsdaten beider, Fotos, Schlüssel und Sicherungen.

| Stelle | Was schiefgehen kann | Gegenmaßnahme | Aufgabe |
|---|---|---|---|
| Empfang | Fremder sendet Daten | Zufälliger Schlüssel pro Person, nur als Hash (nicht umkehrbarer Fingerabdruck) gespeichert, sperrbar | 0.5, 1.6 |
| Empfang | Daten landen beim Falschen | Person kommt nur aus dem Schlüssel | 0.5, 1.5 |
| Empfang | Überlastung | Höchstgröße und Begrenzung pro Schlüssel | 1.5 |
| Kurzbefehl | Schlüssel steckt im geteilten Kurzbefehl | Vor dem Teilen entfernen, bei Verdacht sperren | 1.7 |
| Lesezugang | Leseschlüssel wird gestohlen | Der Dieb kann auch Tagebuch und Notizen lesen, das steht auf der Seite „Konto“. Nur lesen, ohne Fotos, nur als Hash gespeichert, sofort sperrbar. „Zuletzt gelesen“ zeigt fremde Abrufe nur, wenn das eigene Programm gerade nicht liest | 1.12 |
| Lesezugang | Ein Fehler gibt Werte des anderen oder Privates heraus | Person kommt nur aus dem Schlüssel. Die Funktion nennt jedes Feld einzeln. Ein Test prüft jede Spalte mit den Werten beider Personen, ein anderer verlangt bei Neuem eine Entscheidung | 1.12 |
| Datenbank | Einer sieht Daten des anderen | Zugriffsregeln je Zeile, Tests mit falschem Konto | 1.2, 6.2 |
| Anmeldung | Fremder registriert sich oder rät das Passwort | Registrierung gesperrt, lange Passwörter empfohlen, begrenzte Versuche | 1.3 |
| Server | Verwaltungsschlüssel gelangt in den Browser | Nur auf dem Server, automatisch prüfen | 1.2 |
| Garmin | Schlüssel wird gestohlen | Verschlüsselt speichern, nie protokollieren, bei Garmin löschbar | 1.11 |
| Fotos | Verwalter der Datenbank sieht sie | Vor dem Speichern verschlüsseln, Schlüssel bei Justin | 2.7 |
| Freigaben | Rücknahme wirkt nicht sofort | Freigabe bei jeder Abfrage prüfen, nichts zwischenspeichern | 6.1, 6.2 |
| Coach | Zu viele Daten, oder Text in Notizen steuert Claude | Nur Tageswerte des eigenen Kontos, nur lesen, keine Notizen | 7.1, 7.2 |
| Widgets | Schlüssel liegt auf dem Handy | Eigener Leseschlüssel mit wenigen Werten, sperrbar | 9.3 |
| Sicherung | PC geht verloren | Verschlüsselt, Passwort getrennt aufbewahren | 1.9 |
| Protokolle | Gesundheitswerte stehen im Serverprotokoll | Nur Zeit, Anzahl und Fehlercode protokollieren | 0.5 |

Code für Anmeldung, Rechte und Gesundheitsdaten wird sofort unabhängig geprüft, nicht erst am Ende der Stufe.

## Risiken

| Risiko | Was wir tun |
|---|---|
| Kurzbefehl liefert falsche Werte | Stufe 0 deckt das auf. Ersatz ist der Komplettexport |
| Automatik startet nicht | Die App zeigt die letzte Übertragung. Der nächste Lauf füllt sieben Tage auf |
| Garmin liefert einen Wert nicht | Er gilt für Garmin als nicht verfügbar. Die Erholung rechnet ohne ihn und sagt das |
| Garmin-Schlüssel läuft ab | Höchstens ein Jahr gültig. Garmin schreibt etwa eine Woche vorher eine E-Mail |
| Supabase pausiert ein Projekt | Passiert nach einer Woche ohne Nutzung. Betrifft vor allem das Testprojekt, Leandro startet es neu |
| Gratis-Limit erreicht | Nur Tages- und Stundenwerte speichern. Fotos verkleinern, sie sind am ehesten der Engpass. Kein Bezahltarif |
| Justins Vercel lässt sich nicht mit dem Repo verbinden | Das Repo ist öffentlich und Justin ist Admin der Organisation, er kann die Vercel-App dort selbst freigeben. Ob es klappt, zeigt 0.2. Ersatz: Justin veröffentlicht von Hand |
| Vertrauliches landet im öffentlichen Repo | Prüfung in jedem Pull Request, dazu stoppt GitHub bekannte Schlüsselformate beim Hochladen. Selbst erzeugte Schlüssel erkennt es nicht. Ein veröffentlichter Schlüssel wird sofort gesperrt, Löschen allein reicht nicht |
| Jemand ändert `main` direkt | Schutzregel auf GitHub: Änderungen nur per Pull Request, kein Überschreiben, kein Löschen. Eine Zustimmung erzwingt sie nicht, der andere prüft trotzdem |
| Einer hat weniger Zeit | Ab Stufe 1 ist jeder Zwischenstand nutzbar. Aufgaben lassen sich übergeben |
| Lizenz von Open Food Facts | Bedingungen und Quellenangabe vor 5.1 prüfen |

## Prüfungen

- Nach jeder Aufgabe: alle Tests grün, der andere hat geprüft, `todo.md` abgehakt.
- Nach jeder Stufe: „Fertig, wenn“ aus `todo.md` erfüllt, Zwischenstand auf dem iPhone benutzt.
- Verletzt etwas eine Stopp-Regel, ruht alles andere, bis es behoben ist.

## Offen

Punkte E und F in [docs/offene-fragen.md](../docs/offene-fragen.md).
