# Aufgaben

61 Aufgaben: 27 Justin, 29 Leandro, 5 gemeinsam. „Braucht“ nennt Aufgaben, die vorher fertig sein müssen. Zusätzlich muss die vorige Stufe bestanden sein; nur 4 und 5 starten gemeinsam nach Stufe 3.

Für Stufe 0 und 1 steht unter „Prüfen“, wie wir das Ergebnis belegen. Für spätere Stufen ergänzen wir das zu ihrem Beginn, weil es auf den Erfahrungen davor aufbaut.

Ein Haken heißt gebaut und abgenommen. Steht unter einer offenen Aufgabe „Stand“, ist sie gebaut, und die Abnahme fehlt noch. Die Roadmap im README zählt beides als gebaut.

**Aktuell:** Stufe 0, 0.1 bis 0.5 und 0.7 sind erledigt, vorgezogen auch 1.4 (Justin). 0.6 ist seit dem 25.12.2026 ebenfalls erledigt. Gebaut, aber noch nicht abgenommen sind 1.2, 1.3, 1.5, 1.7, 1.8, 1.12, 1.13, 2.1, 2.3, 2.4, 2.5, 2.7, 3.2, 3.3, 3.4, 4.2, 5.1, 5.2 und 5.3. Leandro hat 1.2, 1.3, 1.6, 1.9, 2.2, 2.6, 3.1 und 3.5 vorgezogen. Als Nächstes für Justin: Puls von der Watch in 4.2, danach der Rest von 4.1. Als Nächstes für Leandro: 5.4, dazu 1.11, sobald die Uhr da ist.

## Stufe 0: Techniktest

Beweisen, dass die Daten der Apple Watch kostenlos und richtig ankommen.

- [x] **0.1 · Beide · Offene Fragen klären.** Geräte, Wunschmodule und Datenschutz besprechen, Antworten schriftlich festhalten. *Braucht: nichts*
  - Erledigt am 22.12.2026: Fragen 1 bis 6, Freigabe von SPEC und Plan, Abgleich mit Justins zwei Dateien (Punkt H).
  - Prüfen: In `docs/offene-fragen.md` ist jede bis 0.2 nötige Frage beantwortet. SPEC und Plan sind freigegeben.
- [x] **0.2 · Justin · GitHub und Vercel einrichten.** Repo mit leerer Web-App, beide haben Zugriff, die Testseite ist online. *Braucht: 0.1*
  - Erledigt am 22.12.2026: öffentliches Repo in der Organisation Leosen03, beide sind Admin, Schutzregel für `main`, Schlüssel-Suche, Web-App, Vercel bei Justin. Die Testseite öffnet auf beiden Handys, alle Prüfungen startet `npm run check`.
  - Prüfen: Testseite öffnet auf beiden Handys. Ein Befehl führt alle Prüfungen aus und steht in `SPEC.md`.
- [x] **0.3 · Leandro · Datenbank anlegen.** Zwei Supabase-Projekte in der EU: eins zum Testen, eins für echte Daten. *Braucht: 0.1*
  - Anleitung: `docs/supabase-einrichten.md`, Schritt 1.
  - Prüfen: Beide Projekte zeigen eine EU-Region, kein Bezahltarif aktiv, keine Zugangsdaten im Repo.
- [x] **0.4 · Justin · Kurzbefehl nur lesen lassen.** Er zeigt Schritte, Ruhepuls, HRV und Schlaf auf dem iPhone an, ohne etwas zu senden. *Braucht: 0.1*
  - Erledigt am 22.12.2026: Alle vier Werte erscheinen für gestern. Schritte, Ruhepuls und Schlaf stimmen mit Health überein, HRV ist am Diagramm abgeschätzt. Anleitung: `shortcuts/anleitung-0.4.md`.
  - Beachten: Bei gesperrtem iPhone sind Health-Daten nicht lesbar. Beim Test muss es entsperrt sein.
  - Prüfen: Alle vier Werte erscheinen für gestern. Schritte zählen Handy und Uhr nicht doppelt.
- [x] **0.5 · Leandro · Empfang bauen.** Adresse nimmt erfundene Testwerte an und lehnt Anfragen ohne Schlüssel ab. *Braucht: 0.2, 0.3*
  - Erledigt am 22.12.2026: automatische Tests grün, lokal gegen `health-test` geprüft. Online mit erfundenen Werten: gültiger Schlüssel 200 mit vier Werten, ohne und mit falschem Schlüssel 401.
  - Prüfen: Automatische Tests mit den Dateien aus `contracts/fixtures`: gültig 200, ohne Schlüssel 401, falsche Form 422, unmöglicher Wert abgelehnt und gemeldet.
- [x] **0.6 · Justin · Kurzbefehl senden lassen.** Echte Werte kommen an, drei Tage lang mit Apple Health vergleichen. *Braucht: 0.4, 0.5*
  - Erledigt am 25.12.2026, von Justin vorzeitig beendet: Ruhepuls, HRV und Schlaf haben den Vergleich bestanden. Die Schritte haben nach der Korrektur an zwei Tagen gepasst, der dritte Vergleich entfällt.
  - Prüfen: Protokoll nach `docs/pruefprotokoll-0.6.md`, ausgefüllt außerhalb des Repos.
- [x] **0.7 · Beide · Zusammenarbeit testen.** Jeder ändert eine Kleinigkeit, der andere prüft sie, danach geht sie online. *Braucht: 0.2*
  - Erledigt am 22.12.2026 mit den Pull Requests 2, 4 und 7, siehe „Weg einer Änderung“ in `docs/decisions.md`.
  - Prüfen: Eine Änderung von Leandro und eine von Justin sind online. Der Weg dorthin steht in `docs/decisions.md`.

**Fertig, wenn:** Schritte, Ruhepuls, HRV und Schlaf stimmen an drei Tagen mit Apple Health überein.
**Stopp-Regel:** Fehlt ein Wert, planen wir ihn über den Komplettexport ein, bevor es weitergeht.

- [ ] **Stufe 0 bestanden**, Testdaten gelöscht
  - Stand 25.12.2026: Statt sie zu löschen, haben wir die Werte in Justins Konto übernommen. Leandro bestätigt noch.

## Stufe 1: Fundament

Eine App auf beiden Handys, die sich jeden Tag selbst mit Daten füllt.

- [ ] **1.1 · Beide · Datenformat festlegen.** Namen, Einheiten und Tabellen gemeinsam durchgehen und beschließen. *Braucht: 0.6*
  - Prüfen: `contracts/` steht auf „beschlossen“, Justin hat C und D bestätigt, E ist entschieden.
- [ ] **1.2 · Leandro · Tabellen und Zugriffsrechte.** Jeder kommt nur an eigene Daten. *Braucht: 1.1*
  - Stand: vorgezogen, Migration und Tests fertig. In beiden Projekten ausgeführt und dort geprüft. Offen: Abgleich mit 1.1.
  - Prüfen: Automatische Tests versuchen Lesen, Schreiben, Ändern und Löschen mit dem falschen Konto und ohne Anmeldung, für jede Tabelle.
- [ ] **1.3 · Leandro · Anmeldung.** Zwei Konten mit Passwort, neue Registrierungen gesperrt. *Braucht: 1.2*
  - Stand: vorgezogen, Code und Tests fertig. Registrierung in beiden Projekten gesperrt und geprüft, Anmeldung online und auf dem iPhone klappt. Danach auf Passwort ohne Code umgestellt, auch in beiden Projekten. Die Bremse gegen Raten in der Firewall von Vercel ist an und geprüft (siehe `docs/anmeldung-einrichten.md`). Offen: Justins Konto.
  - Prüfen: Registrierung schlägt auch direkt über die Schnittstelle fehl. Ohne Anmeldung sind keine Daten lesbar.
- [x] **1.4 · Justin · App-Gerüst.** Navigation, hell und dunkel, gemeinsame Bausteine, Symbol auf dem Home-Bildschirm. *Braucht: 0.7*
  - Erledigt am 25.12.2026, vorgezogen vor den Abschluss von Stufe 0: automatisch getestet, auf dem iPhone vom Home-Bildschirm aus geprüft. Alle Bausteine zeigt die Vorschau unter `/bausteine`, in der echten App gibt es die Seite nicht.
  - Beachten: Ein neues Modul bekommt seine Seite unter `app/<bereich>/<modul>/page.tsx`, sie ersetzt dann die Ankündigung. Liegt es an einer anderen Adresse, trägt man sie in `ui/bereiche.ts` als `href` ein, etwa für das Tagebuch.
  - Prüfen: Alle fünf Bereiche auf iPhone und PC erreichbar, auch per Tastatur und mit großer Schrift.
- [ ] **1.5 · Justin · Endgültiger Empfang.** Justin übernimmt den Code aus 0.5. Zweimal senden ergibt dasselbe Ergebnis. *Braucht: 1.2*
  - Stand 25.12.2026: Vorgezogen und gebaut. Teil 1: Bremse gegen zu viele Übertragungen, dazu Tests für sieben Tage auf einmal, doppeltes Senden und beide Zeitumstellungen. Das reicht für 1.7. Teil 2, die Schlafphasen: Die Datenbank ersetzt gesendete Nächte ganz, der Empfang nimmt sie an und lehnt unvollständige Nächte ab. „Health senden 5b“ schickt sie und kennt alle 166 Messwerte, die Kurzbefehle lesen können, siehe `shortcuts/anleitung-health-senden-5.md`. Auf Justins iPhone kommen die Phasen an. Teil 3 vom 26.12.2026: `health_values` nimmt alle übrigen Messwerte auf, je Stunde und je Tag. Der Server verlangt elf davon nach und nach, von Puls bis VO₂max. Die Tabellen stehen in `health-test`. Offen: `health-echt` und der Test mit echten Werten, siehe `shortcuts/plan-alle-werte.md`.
  - Beachten: Korrigiert Apple eine Nacht nachträglich, bleiben alte Phasen stehen, wenn wir nur überschreiben. Vorschlag für 1.1: Der Empfang ersetzt jede gesendete Nacht ganz.
  - Prüfen: Test sendet zweimal, auch gleichzeitig, und zählt die Datensätze. Tests für beide Zeitumstellungen.
- [x] **1.6 · Leandro · Schlüssel und Status.** Schlüssel erstellen und sperren, letzte Übertragung anzeigen. *Braucht: 1.3, 1.4*
  - Erledigt am 22.12.2026, vorgezogen vor 1.4: Migration in beiden Projekten ausgeführt und dort geprüft, Erstellen, Kopieren und Sperren klappen auf dem iPhone. Steht auf der Seite „Konto“ und zieht mit ihr in das App-Gerüst aus 1.4 um.
  - Prüfen: Gesperrter Schlüssel wird sofort abgelehnt. In der Datenbank steht kein Schlüssel im Klartext.
- [ ] **1.7 · Justin · Kurzbefehl fertigstellen.** Startet automatisch und schickt sieben Tage, beim ersten Mal 30. *Braucht: 1.5, 1.6*
  - Stand 25.12.2026: Gebaut und auf Justins iPhone eingerichtet, die letzten sieben Tage sind angekommen. Der Server nennt den fehlenden Tag, höchstens sieben zurück, dazu kommt die letzte Nacht. Die 30 Tage beim ersten Mal übernimmt der Import (2.1). Offen: drei Tage ohne Zutun, siehe `shortcuts/anleitung-1.7.md`.
  - Beachten: Als Auslöser eignet sich das Öffnen einer App, die man morgens immer nutzt. Dann ist das iPhone entsperrt.
  - Prüfen: Läuft drei Tage ohne Zutun. Nach einem Tag ohne Internet ist die Lücke gefüllt.
- [ ] **1.8 · Justin · Heute-Ansicht.** Schlaf, Ruhepuls, HRV, Schritte. Erholung mit Begründung, sobald 14 Tage Daten da sind. *Braucht: 1.4, 1.5*
  - Beachten: Drei Stufen (gut, normal, niedrig) im Vergleich zum eigenen Schnitt der letzten 30 Tage. Keine Punktzahl, sie würde mehr Genauigkeit vortäuschen.
  - Prüfen: Tests mit 13 und 14 Tagen, mit fehlendem Wert und ganz ohne Daten.
  - Stand 25.12.2026: Vorgezogen und gebaut, die automatischen Tests sind da. Auf dem iPhone läuft die Form flüssig, geprüft ohne Werte. Offen: Test mit echten Werten. Werte der letzten Nacht erst mit 1.7.
- [x] **1.9 · Leandro · Wöchentliche Sicherung.** Verschlüsselt auf Leandros PC. *Braucht: 1.2*
  - Erledigt am 23.12.2026: Läuft auf Leandros PC jeden Sonntag. Mit Justins Zustimmung einmal in `health-test` zurückgespielt, Anzahl und Inhalt der Zeilen waren gleich. Danach dort sofort gelöscht.
  - Prüfen: Einmal wirklich ins Testprojekt zurückgespielt, Anzahl der Datensätze stimmt. Danach dort wieder gelöscht.
- [ ] **1.10 · Beide · Sieben Tage Probebetrieb.** Justin vergleicht täglich drei Werte, Leandro prüft mit Testdaten, bis die Uhr da ist. *Braucht: 1.7, 1.8, 1.9*
  - Prüfen: Sieben Tage in Folge vollständig, keine doppelten Datensätze.
- [ ] **1.11 · Leandro · Garmin anbinden.** Server holt täglich Schlaf, Puls, HRV und Schritte, soweit Garmin sie liefert. *Braucht: 1.6 und die Uhr*
  - Beachten: Vor dem Erstellen des Schlüssels Garmins Zusatzbedingungen lesen. Zusätzlich zum täglichen Lauf beim Öffnen der App abrufen.
  - Prüfen: Liste, welche Werte Garmin liefert, steht in `contracts/README.md`. Drei Tage mit Garmin Connect vergleichen. Fehlende Werte zeigt die App als nicht verfügbar. Schlüssel liegt verschlüsselt und steht in keinem Protokoll.
- [ ] **1.12 · Leandro · Lesezugang.** Ein eigenes Programm, etwa ein Dashboard, liest die eigenen Werte. Eigener Schlüssel, nur lesen, sperrbar. *Braucht: 1.6 und 1.5, Teil 2 von Leandro*
  - Stand 25.12.2026: Neu dazugekommen, Justin ist einverstanden. Gebaut, veröffentlicht und auf dem iPhone getestet: `GET /api/read`, Schlüssel auf der Seite „Konto“, Format in `contracts/README.md`. Die SQL-Datei ist in beiden Projekten ausgeführt, nicht noch einmal ausführen. Offen: Test mit dem Dashboard.
  - Beachten: 9.3 kann dieselbe Grundlage nutzen, braucht aber einen Schlüssel mit weniger Werten. Neue Tabellen und Spalten verlangen eine Entscheidung, siehe `tasks/plan.md`.
  - Ergänzung vom 26.12.2026: Auf Justins Wunsch liefert der Lesezugang alle eigenen Daten, auch Tagebuch, Notizen und Gewohnheiten. Gebaut und automatisch getestet. `20270106000000_lesezugang_alles.sql` ist in `health-test` und `health-echt` ausgeführt und kontrolliert.
  - Prüfen: Nur eigene Werte, auch wenn beide am selben Tag welche haben. Der Schlüssel des Kurzbefehls kann nicht lesen, der Leseschlüssel nicht senden. Gesperrt heißt sofort gesperrt. Fotos, Schlüssel und Geräte kommen nirgends vor, Schätzungen nie zwischen Messungen.
- [ ] **1.13 · Leandro · Uhr im Konto wählen.** Apple Watch oder Garmin, danach richten sich die Hinweise in der App. Dazu bekommt die Seite „Konto“ das Design der übrigen App. *Braucht: 1.6*
  - Stand 25.12.2026: Gebaut, automatisch und auf dem iPhone getestet. Die SQL-Datei ist in beiden Projekten ausgeführt, nicht noch einmal ausführen. Die Sicherung enthält die Uhr. Offen: Prüfung durch Justin.
  - Beachten: Neue Hinweise auf den Kurzbefehl fragen vorher `getWatch()`. Mit 1.11 ändern sich die Hinweise für Garmin.
  - Prüfen: Ohne Auswahl ist alles wie vorher. Mit Garmin nennt die App den Kurzbefehl nur noch bei einem aktiven Schlüssel. Werte und Übertragungen bleiben immer sichtbar. Der andere merkt nichts von der Auswahl.

**Fertig, wenn:** Sieben Tage lang fehlt kein Tag und nichts ist doppelt. Eine Sicherung wurde erfolgreich zurückgespielt. 1.11 beginnt, sobald die Uhr da ist. 1.11 bis 1.13 halten keine Stufe auf.
**Stopp-Regel:** Sieht einer Daten des anderen, wird nichts Neues gebaut, bis das behoben ist.

- [ ] **Stufe 1 bestanden**, Rest geschätzt

## Stufe 2: Schlaf, Herz und Archiv

Die komplette Vergangenheit importieren und Trends sichtbar machen.

- [ ] **2.1 · Justin · Import des Health-Exports.** Der PC liest die ZIP-Datei und lädt nur Tages- und Stundenwerte hoch. *Braucht: 1.10*
  - Stand: Vorgezogen, die Tageswerte (Schlaf, Ruhepuls, HRV, Schritte) und die Schlafphasen alter Nächte sind gebaut, unter Trends > Archiv. Nächte, die schon Phasen haben, bleiben unverändert. Schickte der Kurzbefehl eine Nacht zu früh und kam danach nichts mehr, fehlt ihr Ende auch nach dem Import. Ganz ersetzen kann sie nur eine Datenbankfunktion. Gelesen wird die Datei im Browser. Offen: der Vergleich mit Justins echtem Export und die Stundenwerte, für sie gibt es seit 1.5 die Tabelle `health_values`.
  - Beachten: Seit dem 25.12.2026 darf Justin den Export in der echten App hochladen. Alle Tage zählen nach deutscher Zeit, auf Reisen kann ein Wert am falschen Tag landen. Gewicht trägt man im Tracker ein (2.7), der Export bringt es nicht mit.
  - Prüfen: Die fünf Tage aus der Vorschau stimmen mit Apple Health überein. Zweimal hochladen ändert nichts.
- [x] **2.2 · Leandro · Diagramm-Bausteine.** Tag, Woche, Monat und Jahr. Gut lesbar auf iPhone und PC. *Braucht: 1.10*
  - Erledigt am 23.12.2026, vorgezogen vor 1.4 und 1.10: mit erfundenen Werten, auf dem iPhone getestet. Ansehen in der Vorschau unter `/diagramme`, in der echten App gibt es die Seite nicht. Nach 1.4 Farben und Abstände angleichen, sie stehen am Anfang von `diagramme/diagramme.module.css`.
  - Beachten: Die Bausteine laden keine Daten. Wer sie benutzt, übergibt höchstens einen Wert pro Tag, die Auswahl „von Hand vor Uhr“ passiert vorher. Die Stundenwerte brauchen noch ihre Tabelle. Ein anderer Zeitraum lässt sich nur mit Internet öffnen. Prozentwerte brauchen in 2.4 eine Obergrenze von 100 auf der Achse. Bei der Farbanpassung auch den schwachen Kontrast der Spanne prüfen (`--series-soft`).
  - Prüfen: Alle vier Ansichten auf iPhone und PC, auch per Tastatur und mit großer Schrift. Fehlende Werte bleiben Lücken. Tage mit Zeitumstellung haben 23 und 25 Stunden.
- [ ] **2.3 · Justin · Modul Schlaf.** Dauer, Phasen, Regelmäßigkeit, Schlafdefizit. *Braucht: 2.1, 2.2*
  - Stand 25.12.2026: Vorgezogen und gebaut, automatisch getestet: Dauer, Phasen jeder Nacht zum Antippen, Schlafkonto, Regelmäßigkeit, Schlafzeiten und Verlauf. Fehlende Phasen der letzten sieben Nächte holt der Empfang einmal nach. Die Phasen erscheinen auf Justins iPhone mit echten Werten. Offen: Vergleich einer Nacht mit Health, „Schlafzeiten“ ab 14 Nächten mit Phasen.
  - Alte Nächte: Der Import (2.1) bringt ihre Phasen mit. Unter „Verlauf“ stehen sie als Nordlicht für Woche, Monat und Jahr, in der Tagesansicht mit allen Phasen. Offen: Test auf dem iPhone mit Justins echtem Export.
- [ ] **2.4 · Leandro · Modul Herz und Körper.** Puls, HRV, VO₂max, Blutsauerstoff, Temperatur, Blutdruck. *Braucht: 2.1, 2.2*
  - Stand 25.12.2026: Vorgezogen, Ruhepuls und HRV sind gebaut und automatisch getestet: eigener üblicher Bereich, Vergleich mit sonst, Verlauf, Apple und Garmin nie gemischt. Leandro hat es in der Vorschau getestet. VO₂max, Blutsauerstoff und Handgelenktemperatur kommen ab 1.5, Teil 3, in `health_values` an. Blutdruck misst die Uhr nicht, den müsste jemand eintragen.
- [ ] **2.5 · Justin · Persönlicher Normalbereich.** Hinweis, wenn mehrere Werte gleichzeitig ungewöhnlich sind. Ohne Diagnose. *Braucht: 2.3, 2.4*
  - Stand 25.12.2026: Vorgezogen vor 2.3 und 2.4, mit Schlaf, Ruhepuls und HRV. „Heute“ zeigt einen Hinweis, wenn mindestens zwei davon am selben Tag zwei Standardabweichungen vom eigenen Schnitt abweichen, mindestens aber 45 Minuten, 3 Schläge oder 9 Millisekunden. Offen: Test auf dem iPhone und mit echten Werten, weitere Herzwerte nach 2.4.
  - Prüfen: Ein einzelner auffälliger Wert, veraltete Werte und weniger als 14 Vergleichstage lösen keinen Hinweis aus.
- [x] **2.6 · Leandro · Export und Löschen.** Jeder kann alle eigenen Daten herunterladen oder entfernen. *Braucht: 1.10*
  - Erledigt am 22.12.2026, vorgezogen vor 1.10: Migration in beiden Projekten ausgeführt und dort mit erfundenen Personen geprüft, das Herunterladen klappt auf dem iPhone. Steht auf der Seite „Konto“. Nach 1.4 den Download noch einmal als App vom Home-Bildschirm testen. Justins Werte aus Stufe 0 erreicht es erst, wenn sie zu Justins Konto gehören. Spätere Tabellen kommen mit ihrer Aufgabe dazu.
  - Prüfen: Die Datei enthält jede Tabelle mit persönlichen Daten. Nach dem Löschen ist nichts Eigenes übrig und vom anderen alles noch da.
- [ ] **2.7 · Justin · Weight Tracker übernehmen.** Justins fertiger Tracker kommt mit gleichem Aussehen in die App, samt Fotos und Messungen. *Braucht: 1.10*
  - Beachten: Umfänge aus Fotos schätzen entfällt, das würde API-Kosten verursachen. Von Hand eintragen geht weiter. Das Original bleibt in Betrieb, bis die Prüfung bestanden ist.
  - Stand 25.12.2026: Vorgezogen vor 1.10. Der Tracker ist in der App, jedes Konto hat eigene Werte und verschlüsselte Fotos. Automatisch getestet, alle Werte stimmen mit dem Original überein. Tabellen, Foto-Schlüssel und alle alten Messungen sind da, auch die aus der bisherigen Gewichts-App. Tägliches Wiegen geht direkt im Tracker, mit Zeiträumen im Diagramm. Offen: tägliches Wiegen auf dem iPhone testen. Schritte in `gewicht/anleitung.md`.
- [ ] **2.8 · Leandro · Garmin-Extras.** Body Battery, Stress und ältere Werte, soweit Garmin sie liefert. Hält die Stufe nicht auf. *Braucht: 1.11, 2.2*

**Fertig, wenn:** Justins Archiv ist am PC sichtbar. Fünf zufällige Tage stimmen mit Apple Health überein. Der Weight Tracker zeigt dieselben Werte wie das Original.

- [ ] **Stufe 2 bestanden**

## Stufe 3: Tagebuch und Gewohnheiten

Alles erfassen, was die Watch nicht messen kann.

- [x] **3.1 · Leandro · Schnelle Eingabe.** Stimmung, Energie, Stress, Koffein, Alkohol, Notiz und eigene Felder. *Braucht: 2.2*
  - Stand 26.12.2026: Ist auch die gröbste Stufe zu langsam, steht das Wasser still und zeichnet nur noch bei Änderungen (Branch `l/3.1-langsame-geraete`). Anlass war der Test „Eintrag anlegen, ändern und löschen“, der auf GitHub ohne Grafikkarte bis zu 30 Sekunden brauchte. Ob er dort jetzt schneller ist, zeigt erst der nächste Pull Request.
  - Erledigt am 23.12.2026, vorgezogen: Justin hat den Tabellen zugestimmt, sie sind in beiden Projekten angelegt und kontrolliert. Vorher in der Vorschau auf dem iPhone getestet. Die wöchentliche Sicherung enthält das Tagebuch. Die Kachel unter „Eintragen“ führt dorthin.
- [ ] **3.2 · Justin · Gewohnheiten und Ziele.** Serien, Wochenziele und Meilensteine. *Braucht: 2.5*
  - Stand 25.12.2026: Vorgezogen, bevor 2.5 abgenommen ist. Die Seite mit Jahresringen, Serien und Meilensteinen und der Abschnitt „Heute abhaken“ sind gebaut und getestet. Leandro hat die Tabellen geprüft, die SQL-Datei ist in `health-test` ausgeführt, dort nicht noch einmal ausführen. Auf Justins iPhone in der Vorschau getestet: Haken bleiben nach dem Neuladen da. Die Tabellen stehen auch in `health-echt`, die Kontrollabfrage stimmt. Seit dem 25.12.2026 online. Offen: in der echten App ansehen.
  - Beachten: Die Nummern bis `20270101000000` sind vergeben, die Tabellen brauchen eine spätere. Der Vorschlag baut seit dem 25.12.2026 auf der Fassung von 1.13 auf, „Alles löschen“ entfernt also auch Leseschlüssel und Uhr.
- [ ] **3.3 · Leandro · Mitteilungen.** Erinnerungen, die jeder einzeln an- und abschaltet. *Braucht: 3.1*
  - Stand 25.12.2026: Vorgezogen, die tägliche Erinnerung ist gebaut und automatisch getestet, die Tabellen stehen in beiden Projekten. Sichtbar wird sie erst mit den Schlüsseln in Vercel (`mitteilungen/anleitung.md`). Offen: Schlüssel eintragen, echte Mitteilung auf dem iPhone.
- [ ] **3.4 · Justin · Morgen und Abend.** Morgenbericht und kurzer Rückblick am Abend. *Braucht: 3.1, 3.2*
  - Stand 26.12.2026: Vorgezogen und gebaut, automatisch getestet. „Heute“ zeigt von 4 bis 12 Uhr eine Karte zum Morgenbericht (`/morgen`), ab 18 Uhr zum Rückblick (`/abend`). Neue Tabellen braucht es nicht. Regeln in `heute/plan-3.4.md`. Offen: Test auf dem iPhone, einmal morgens und einmal abends.
  - Beachten: Tagebucheinträge nach Mitternacht zählen zum neuen Tag. Der Rückblick gehört bis 4 Uhr noch zum vergangenen Tag und lässt sie weg.
  - Später: Die Erinnerung aus 3.3 öffnet das Tagebuch. Sie könnte abends zum Rückblick führen, das ist Leandros Ordner.
- [x] **3.5 · Leandro · Atemübung und Meditation.** Timer, dessen Ergebnis im Tagebuch landet. *Braucht: 3.1*
  - Erledigt am 23.12.2026, vorgezogen: Justin hat den zwei neuen Spalten in `entries` zugestimmt, sie sind in beiden Projekten angelegt und kontrolliert. Vorher in der Vorschau auf dem iPhone getestet.

**Fertig, wenn:** Beide haben 14 Tage lang Einträge gemacht. Ein Eintrag dauert unter 15 Sekunden.

- [ ] **Stufe 3 bestanden**

## Stufe 4: Training

Trainings planen, erfassen und mit der Erholung verbinden. Läuft gleichzeitig mit Stufe 5.

- [ ] **4.1 · Justin · Übungen und Pläne.** Übungsliste mit Muskelgruppen, eigene Trainingspläne. *Braucht: 3.4*
  - Stand 26.12.2026: Vorgezogen, der Teil ohne neue Tabellen ist gebaut und automatisch getestet. Zwei fertige Programme mit je vier Tagen, „Gym“ und „Zuhause“ ohne Geräte, gut 100 Übungen und der Körper, auf dem die trainierten Muskeln glühen. Plan in `training/plan-4.1.md`. Dazu kam die Wahl des Ziels (Muskeln aufbauen oder abnehmen), und jede Übung wird im Video oder von einer Figur vorgemacht.
  - Offen: Test auf dem iPhone. Eigene Übungen und eigene Pläne brauchen drei Tabellen, die Leandro prüft. Sie kommen nach 5.2 und 5.3.
- [ ] **4.2 · Justin · Training live.** Sätze, Gewichte und Pausentimer. Funktioniert auch ohne Internet. *Braucht: 4.1*
  - Stand 26.12.2026: Vorgezogen, die Uhr für Sätze und Pausen läuft, auch ohne Internet. Am Ende stehen die geschätzten Kalorien, und die Gewohnheit „Training“ hakt sich selbst ab. In der Pause trägt man Gewicht und Wiederholungen ein, vorausgefüllt vom letzten Mal. Das Training wird gespeichert, ohne Internet später von selbst, und steht mit allen Sätzen unter „Letzte Trainings“. Plan in `training/plan-4.2.md`.
  - Die Tabelle steht in `health-test` und `health-echt`. Offen: Test auf dem iPhone, Puls von der Apple Watch.
- [ ] **4.3 · Justin · Fortschritt.** Bestleistungen, geschätztes Maximum, Volumen pro Muskelgruppe. *Braucht: 4.2*
- [ ] **4.4 · Justin · Belastung und Strecken.** Wochenbelastung neben der Erholung, Laufstrecken aus dem Import. *Braucht: 4.3, 2.1*

**Fertig, wenn:** Justin hat zwei Wochen damit trainiert, ohne einen Satz zu verlieren. Leandro hat alles geprüft.

- [ ] **Stufe 4 bestanden**

## Stufe 5: Ernährung

Essen und Trinken schnell erfassen. Läuft gleichzeitig mit Stufe 4.

- [ ] **5.1 · Leandro · Lebensmittel und Barcode.** Scan über Open Food Facts, fehlende Produkte selbst anlegen. *Braucht: 3.5*
  - Stand 25.12.2026: Vorgezogen, Scannen, Eintippen, Nährwerte und eigene Produkte sind gebaut und automatisch getestet. Geschätzte Werte von Open Food Facts zeigt die App nicht. Leandro hat es in der Vorschau getestet, die Tabelle steht in beiden Projekten. Gefundene Produkte merkt sich die App noch nicht, dafür fehlt die Entscheidung zur Lizenz (ODbL).
  - Stand 26.12.2026: Justin hat die Suche nach Namen ergänzt: 7.140 amtliche Grundlebensmittel, auch offline, und Marken aus Open Food Facts. Treffer und Barcode-Funde lassen sich mit Menge und Tageszeit eintragen, zuletzt Gegessenes steht oben. Keine neue Tabelle. Offen: Prüfung durch Leandro (Lizenz, siehe `docs/decisions.md`) und Test auf dem iPhone.
- [ ] **5.2 · Leandro · Tagesprotokoll.** Kalorien, Makros und Wasser mit eigenen Zielen. *Braucht: 5.1*
  - Stand 25.12.2026: Vorgezogen, die Seite mit Essen, Wasser, Tagessumme und eigenen Zielen ist gebaut, automatisch getestet und geprüft. Funde von Open Food Facts lassen sich seit dem 26.12.2026 eintragen, Leandro prüft noch die Lizenz (ODbL).
  - Stand 26.12.2026: Gestaltung an Startseite, Schlaf und Tagebuch angepasst, der Tag erscheint als Zitrusscheibe im Wasserglas. Herunterladen, Löschen und Lesezugang kennen das Tagesprotokoll. `20270107000000_tagesprotokoll.sql` ist in `health-test` und `health-echt` ausgeführt und kontrolliert (`docs/supabase-einrichten.md`, Abschnitt 20). Offen: Test auf dem iPhone, Prüfung durch Justin.
- [ ] **5.3 · Leandro · Rezepte.** Eigene Rezepte, Vorlagen und Einkaufsliste. *Braucht: 5.2*
  - Stand 26.12.2026: Rezepte aus eigenen Produkten, Eintragen in Portionen, eingetragene Rezepte als eine Zeile im Tag und die Einkaufsliste sind gebaut und automatisch getestet. Ein Rezept mit einer Portion dient als Vorlage. Herunterladen, Löschen und Lesezugang kennen Rezepte und Einkaufsliste. `20270108000000_rezepte.sql` ist in `health-test` ausgeführt. Offen: dieselbe Datei in `health-echt` (`docs/supabase-einrichten.md`, Abschnitt 21), Test auf dem iPhone, Prüfung durch Justin.
- [ ] **5.4 · Leandro · Koffein-Verlauf.** Geschätzte Restmenge bis zur Schlafenszeit. *Braucht: 5.2, 3.1*
  - Stand 26.12.2026: gebaut und automatisch getestet, steht im Tagebuch unter dem Formular, sobald Koffein eingetragen ist. Kein SQL nötig. Offen: Rechenweg bestätigen (`docs/decisions.md`), Test auf dem iPhone, Prüfung durch Justin.

**Fertig, wenn:** Leandro hat eine Woche vollständig erfasst. Justin hat alles geprüft.

- [ ] **Stufe 5 bestanden**

## Stufe 6: Zu zweit

Teilen, vergleichen und gegeneinander antreten.

- [ ] **6.1 · Leandro · Freigaben.** Pro Messwert, anfangs aus, jederzeit zurücknehmbar. *Braucht: 4.4, 5.4*
- [ ] **6.2 · Justin · Angriffstest.** Justin versucht, an nicht freigegebene Testdaten zu kommen. *Braucht: 6.1*
- [ ] **6.3 · Leandro · Vergleich.** Freigegebene Werte nebeneinander. *Braucht: 6.2*
- [ ] **6.4 · Justin · Challenges.** Bestenliste und gemeinsame Ziele. *Braucht: 6.2*
- [ ] **6.5 · Justin · Pläne und Rezepte teilen.** Kopie für den anderen, das Original bleibt unverändert. *Braucht: 6.2*

**Fertig, wenn:** Alle Freigabe-Tests bestehen. Eine Rücknahme wirkt sofort.
**Stopp-Regel:** Ohne bestandenen Angriffstest geht keine Freigabe online.

- [ ] **Stufe 6 bestanden**

## Stufe 7: Claude als Coach

Fragen zu den eigenen Daten stellen, ohne Zusatzkosten.

**Vor Beginn klären:** Leandro nutzt den Coach vorerst nicht. Bauen wir ihn trotzdem, bleibt er für jeden aus, bis er ihn selbst einschaltet.

- [ ] **7.1 · Leandro · Connector für Claude.** Liest nur Tageswerte des eigenen Kontos und kann nichts ändern. *Braucht: 6.3*
  - Beachten: Vor der ersten Nutzung prüft jeder in den Claude-Einstellungen, ob Chats zum Training verwendet werden dürfen.
- [ ] **7.2 · Leandro · Ein- und Ausschalter.** Eigener Schlüssel pro Person, sofort sperrbar. *Braucht: 7.1*
- [ ] **7.3 · Justin · Anweisungen für den Coach.** Wochenrückblick, Trainingsvorschlag, keine Diagnosen. *Braucht: 7.1*
- [ ] **7.4 · Justin · Kontrollfragen.** Zehn Fragen, deren Antworten wir vorher selbst ausrechnen. *Braucht: 7.2, 7.3*

**Fertig, wenn:** Zehn Kontrollfragen sind richtig beantwortet, jeweils mit den Werten dahinter.

- [ ] **Stufe 7 bestanden**

## Stufe 8: Labor und Gesundheitsakte

Eigene Experimente auswerten und Gesundheitsdaten ordnen.

- [ ] **8.1 · Justin · Zusammenhänge.** Zwei Werte vergleichen, immer mit Zahl der Tage. Hinweis statt Beweis. *Braucht: 7.4*
- [ ] **8.2 · Justin · Experimente.** Zeitraum mit und ohne Änderung vergleichen. *Braucht: 8.1*
- [ ] **8.3 · Justin · Wetter.** Temperatur und Luftdruck als zusätzliche Werte. *Braucht: 8.1*
- [ ] **8.4 · Leandro · Symptome und Medikamente.** Verlauf und Erinnerungen, keine Empfehlungen. *Braucht: 7.4*
  - Beachten: Mitteilungen können ausbleiben. Die App sagt deutlich, dass Erinnerungen nur eine Hilfe sind.
- [ ] **8.5 · Leandro · Blutwerte, Impfungen, Termine.** Mit Verlauf und Referenzbereich aus dem Laborbericht. *Braucht: 8.4*
- [ ] **8.6 · Leandro · PDF für den Arzt.** Zeitraum und Inhalte selbst auswählen. *Braucht: 8.5*

**Fertig, wenn:** Ein Experiment ist ausgewertet und ein PDF-Bericht erstellt.

- [ ] **Stufe 8 bestanden**

## Stufe 9: Ausbau

Rückblicke, Erfolge und Widgets für den Home-Bildschirm.

- [ ] **9.1 · Justin · Jahresrückblick.** Rekorde, Entwicklung und schönste Trainings. *Braucht: 8.2*
- [ ] **9.2 · Leandro · Erfolge.** Abzeichen für Serien, Ziele und Rekorde. *Braucht: 8.6*
- [ ] **9.3 · Leandro · Daten für Widgets.** Adresse liefert nur wenige Tageswerte. Eigener Schlüssel, nur lesen, sperrbar. *Braucht: 9.2*
- [ ] **9.4 · Justin · Widgets für das iPhone.** Erholung, Schlaf und Gewicht über die kostenlose App Scriptable. *Braucht: 9.1, 9.3*
  - Beachten: Gewicht nur auf dem Home-Bildschirm, weil andere den Sperrbildschirm sehen können. Der Schlüssel liegt im Schlüsselbund von Scriptable, nicht im Skript.
- [ ] **9.5 · Beide · Ideenliste durchgehen.** Zum Beispiel eine eigene iPhone-App als Experiment. *Braucht: 9.4*

**Fertig, wenn:** Die Widgets zeigen dieselben Werte wie die App. Danach entscheiden wir jede Idee einzeln.

- [ ] **Stufe 9 bestanden**
