# Entscheidungen

„Vorschlag“ heißt: steht in Justins Vorschlag vom 22.12.2026 und gilt, sobald beide zustimmen.

| Thema | Entscheidung und Grund | Stand |
|---|---|---|
| Repo | Öffentlich, in der gemeinsamen Organisation [Leosen03](https://github.com/Leosen03), beide sind Admin. **Weicht vom Vorschlag ab**, dort war es privat und bei Justin. Grund: Private Repos einer Organisation lassen sich im Gratis-Tarif von Vercel nicht verbinden, das Repo muss also öffentlich bleiben | entschieden, 22.12.2026 |
| Vercel | Bei Justin. So liegen Datenbank (Leandro) und Foto-Schlüssel (Justin) nicht in einer Hand | entschieden, 22.12.2026 |
| Technik | Next.js mit TypeScript, Vitest und Playwright. Oberfläche und Server liegen in einem Projekt, Begründung in `tasks/plan.md` | entschieden, 22.12.2026 |
| Spezifikation und Plan | Von beiden freigegeben | entschieden, 22.12.2026 |
| Aufteilung | Wie im Vorschlag, kein Tausch von Training und Ernährung | entschieden, 22.12.2026 |
| Coach | Leandro nutzt ihn vorerst nicht, von ihm gehen also keine Werte an Anthropic. Ob und für wen wir Stufe 7 bauen, klären wir vor ihrem Beginn | entschieden, 22.12.2026 |
| Server in Frankfurt | `vercel.json` legt die Region `fra1` fest. Ohne Angabe rechnet Vercel in den USA, unsere Gesundheitsdaten sollen in der EU bleiben | Vorschlag Leandro, Justin prüft |
| Echte Werte ins echte Projekt | Vercel „Production“ schreibt in `health-echt`, „Preview“ und lokal in `health-test`. Auch die Werte aus 0.6 sind echte Gesundheitsdaten | Vorschlag Leandro, Justin prüft |
| Bibliotheken für den Empfang | `ajv` und `ajv-formats` (MIT) prüfen direkt gegen `contracts/openapi.json`. `@electric-sql/pglite` (Apache-2.0) ist Postgres im Arbeitsspeicher, nur für Tests | Vorschlag Leandro, Justin prüft |
| Zugriffsrechte vor 1.1 | 1.2 ist vorgezogen, weil „jeder sieht nur Eigenes“ nicht vom Kurzbefehl abhängt. Ändert 1.1 das Format, kommt eine weitere Migration dazu | entschieden von Leandro, 22.12.2026 |
| Angemeldete dürfen nur lesen | Schreiben kann nur der Server. Ausnahmen: eigene Schlüssel erstellen und sperren (1.6), alles Eigene löschen (2.6). Eigene Einträge bekommen Rechte mit der Aufgabe, die sie braucht (2.7, 3.1) | entschieden von Leandro, 22.12.2026 |
| Anmeldung ohne zweiten Faktor | Der Code aus einer App war für ein Hobbyprojekt zu lästig. Empfohlen ist ein langes Passwort aus dem Passwortmanager. Bekannter Nachteil: Wer ein Passwort kennt, sieht alle Werte dieser Person | entschieden von beiden, 22.12.2026 |
| Person ist das Konto | `person_id` ist die Kennung des Kontos bei Supabase. Noch ohne feste Verknüpfung, damit Schlüssel aus Stufe 0 weiterlaufen. Sie kommt nach Stufe 0 | entschieden von Leandro, 22.12.2026 |
| Tabellen kommen mit ihrer Stufe | Neu ist nur `sleep_segments` für 1.5. Für `hourly_metrics`, `workouts`, `entries` und `shares` fehlen noch genaue Angaben, sie zu raten hieße später umbauen | entschieden von Leandro, 22.12.2026 |
| Eigene Schlüssel mit den Rechten der Person | Erstellen und Sperren läuft mit der Anmeldung der Person, nicht mit dem Verwaltungsschlüssel. So schützt die Datenbank selbst fremde Schlüssel. Sperren lässt sich in der App nicht zurücknehmen. Seit 2.6 könnte die Person selbst einen gesperrten Schlüssel an der App vorbei löschen und neu eintragen, das ist nicht mehr, als einen neuen zu erstellen | entschieden von Leandro, 22.12.2026 |
| Löschen entfernt auch die Schlüssel | Sonst füllt der Kurzbefehl am nächsten Morgen die letzten sieben Tage wieder auf. Das Konto selbst bleibt, es lässt sich nur im Dashboard von Supabase löschen. Zum Bestätigen tippt man ein Wort ein | entschieden von Leandro, 22.12.2026 |
| Tagebuch in `entries` | Eine Zeile je Eintrag, mit festen Spalten für Stimmung, Energie, Stress, Koffein, Alkohol und Notiz. Eigene Felder stehen in `entry_fields`, ihre Werte im Eintrag. Mehrere Einträge am Tag sind möglich. Spalten für Ernährung und Gewohnheiten kommen mit ihrer Stufe | entschieden von beiden, 23.12.2026 |
| Der Tag eines Eintrags wird berechnet | Gespeichert sind Zeitpunkt und Zeitzone. Eine eigene Spalte für den Tag könnte beidem widersprechen. Einträge nach Mitternacht zählen zum neuen Tag, das berücksichtigt der Morgenbericht (3.4) | entschieden von beiden, 23.12.2026 |
| 0 im Tagebuch ist erlaubt | „Kein Alkohol“ ist eine Angabe und etwas anderes als „nichts eingetragen“. Nicht Eingetragenes bleibt leer | entschieden von beiden, 23.12.2026 |
| Koffein je Getränk | Richtwerte der EFSA (EU-Behörde für Lebensmittelsicherheit): [EFSA erklärt Koffein, 2015](https://www.efsa.europa.eu/sites/default/files/corporate_publications/files/efsaexplainscaffeine150527.pdf). Sie sind ungefähr und lassen sich überschreiben | entschieden von Leandro, 23.12.2026 |
| Koffein je Marke | Monster, Red Bull, Kong Strong und Effect enthalten 32 mg je 100 ml: [Verbraucherzentrale Niedersachsen, 2023](https://www.verbraucherzentrale-niedersachsen.de/sites/default/files/medien/141/dokumente/Energy-Drink-Tabelle.pdf) (Monster, Red Bull), [CodeCheck](https://www.codecheck.info/p/lebensmittel/getraenke/energy-drinks/kong-strong-colossus-wild-power-energy-drink.html) (Kong Strong), [Produkt-Handel](https://produkt-handel.de/effect-classic-energy-24-0-33l-dosen) (Effect). LevlUp: 200 mg je Portion von 8 g. Der Hersteller nennt je nach Sorte 200 bis 250 mg | Wunsch von Justin, 25.12.2026 |
| Atemübung und Meditation im Tagebuch | Zwei Spalten in `entries` mit ganzen Minuten (1 bis 240). Gezählt wird die Zeit zwischen Beginn und Ende, deshalb stimmt sie auch nach gesperrtem Bildschirm. Als Zeitpunkt gilt der Beginn. Unter einer Minute wird nichts gespeichert | entschieden von beiden, 23.12.2026 |
| Anmeldung läuft nur auf dem Server | Die Cookies sind so für Skripte im Browser unsichtbar. Der Browser spricht nie direkt mit Supabase | entschieden von Leandro, 22.12.2026 |
| Bibliotheken für die Anmeldung | `@supabase/supabase-js` und `@supabase/ssr` (beide MIT). Anmeldung selbst zu bauen wäre riskanter | entschieden von Leandro, 22.12.2026 |
| Sicherung über die Data API | Eigenes Skript mit AES-256-GCM statt `pg_dump`. So braucht der PC weder PostgreSQL noch das Passwort der Datenbank | entschieden von Leandro, 22.12.2026 |
| Diagramme selbst gezeichnet | Es gibt nur Säulen und Linien, dafür lohnt keine Bibliothek. Gezeigt werden Kalenderzeiträume, die Woche beginnt am Montag. Im Jahr ist ein Punkt der Schnitt pro Tag, nicht die Monatssumme | entschieden von Leandro, 22.12.2026 |
| „Eintragen“ statt „+“ | Die fünf Bereiche heißen Heute, Trends, Eintragen, Labor und Wir. Eine Leiste führt zu Bereichen, ein Pluszeichen sähe nach einer Aktion aus. Das Konto liegt oben rechts | entschieden von Justin, 23.12.2026 |
| Ohne Anmeldung nur die Anmeldeseite | Alle fünf Bereiche verlangen ein Konto, auch solange sie noch leer sind | entschieden von Justin, 23.12.2026 |
| Offline nur ein Hinweis | Der Service Worker speichert eine einzige Seite ohne persönliche Angaben. Gesundheitswerte bleiben so auf dem Server und liegen nicht unbemerkt auf dem Gerät | entschieden von Justin, 23.12.2026 |
| Regel der Erholung | Schlaf, Ruhepuls und HRV werden mit den 30 Tagen davor verglichen. Ein Wert fällt auf ab 1,25 Standardabweichungen vom eigenen Schnitt, mindestens aber 15 Minuten, 1 Schlag oder 3 ms. Mehr bessere als schlechtere Werte ergeben „Gut“, umgekehrt „Niedrig“, sonst „Normal“. Nötig sind zwei der drei Werte mit je 14 Vergleichstagen. Eine Faustregel, keine medizinische Bewertung | entschieden von Justin, 25.12.2026 |
| Heute zeigt den neuesten Tag | Der Kurzbefehl schickt bisher nur den Vortag, deshalb steht „Gestern“ über den Werten. Sind sie älter, steht der Tag da und die Erholung bleibt offen. Die letzte Nacht kommt mit 1.7 | entschieden von Justin, 25.12.2026 |
| Leuchtende Form für die Erholung | Schlaf, Ruhepuls und HRV verziehen je eine Seite. Gezeichnet mit WebGL, ohne Bibliothek. Alles steht auch als Text da, ohne Grafikkarte bleibt eine einfarbige Scheibe, bei „Bewegung reduzieren“ steht die Form still | entschieden von Justin, 25.12.2026 |
| Mond für den Schlaf | Der Mond ist voll, wenn eine Nacht so lang war wie der eigene Schnitt der 30 Nächte davor. Vor 14 Nächten zählt die längste. Alles steht auch als Text da, ohne Grafikkarte erscheint ein einfacher Mond. Er steht still, sobald er seine Phase erreicht hat. | Vorschlag von Justin, 25.12.2026 |
| Schlafkonto | Sieben Nächte gegen den eigenen Schnitt der 30 Nächte davor, kein allgemeiner Richtwert. Eine fehlende Nacht zählt nicht als Minus. | Vorschlag von Justin, 25.12.2026 |
| Gesendete Nacht ersetzt die alte | Apple berichtigt Schlafphasen nachträglich. Würden wir nur ergänzen, blieben falsche Phasen stehen. Dafür darf der Server Zeilen in `sleep_segments` löschen, sonst nirgends | entschieden von beiden, 25.12.2026 |
| Unmögliche Phase lehnt die ganze Nacht ab | Der Rest würde sonst die gespeicherte Nacht ersetzen, und Schlaf ginge verloren. So bleibt die alte Nacht stehen, bis eine vollständige ankommt | Vorschlag von Justin, 25.12.2026, Leandro prüft |
| Garmin-Daten | Genutzt wird, was die Schnittstelle liefert. Der Rest gilt für Garmin als nicht verfügbar | entschieden, 22.12.2026 |
| Quelle `manual` | Weight Tracker und eigene Trainings kommen von keiner Uhr | entschieden von Leandro, Justin bestätigt in 1.1 |
| Quelle gehört zur Eindeutigkeit von `daily_metrics` | **Erweitert den Vorschlag.** Sonst überschreibt ein Wert den anderen, je nachdem, welcher später ankommt. Angezeigt wird von Hand vor Uhr. Wird der Handwert gelöscht, gilt wieder der Uhrwert | entschieden von Leandro, Justin bestätigt in 1.1 |
| Web-App statt iPhone-App | Eine iPhone-App kostet 99 $ pro Jahr oder läuft nach sieben Tagen ab. Die Web-App ist kostenlos, kann Mitteilungen senden und ist am PC das Dashboard | Vorschlag |
| Datenbank | Supabase in der EU, ein Projekt zum Testen und eines für echte Daten. Mehr als zwei aktive Projekte erlaubt der Gratis-Tarif nicht | Vorschlag |
| Nur Tages- und Stundenwerte | Hält uns unter den Gratis-Grenzen (500 MB Datenbank je Projekt, 1 GB Dateien) und sammelt weniger Daten | Vorschlag |
| Apple-HRV und Garmin-HRV getrennt | Unterschiedlich gemessen und nicht vergleichbar, deshalb `hrv_sdnn` und `hrv_garmin` | Vorschlag |
| Eigene Sicherung | Wöchentlich, verschlüsselt, auf Leandros PC. Der Gratis-Tarif von Supabase enthält keine automatischen Sicherungen | Vorschlag |
| Kein Datum in der Roadmap | Tempo noch unbekannt, Schätzung nach Stufe 1 | Vorschlag |
| Ordner `contracts/` statt `shared/` | Gleicher Zweck wie `shared` im Vorschlag, Aufbau wie in unserem Projekt `chess-coach` | Entwurf |
| Bremse im Empfang | Höchstens 60 gespeicherte Übertragungen pro Person in 10 Minuten, danach Antwort 429. Ein Lauf des Kurzbefehls braucht zwei. Gezählt wird in `sync_runs`, dafür ändert sich keine Tabelle | entschieden von Justin, 25.12.2026 |
| Ein Kurzbefehl für alles | „Health senden 5“ kennt alle 166 Messwerte, die Kurzbefehle lesen können, und schickt die, die der Server verlangt. Neue Auswertungen brauchen danach nur eine Änderung am Server. Trainings, EKG, Gemütszustand, Medikamente und Zeit bei Tageslicht liest die Aktion von Apple nicht, sie kommen nur über den Health-Export | Wunsch von Justin, 25.12.2026, Leandro muss dem Vertrag zustimmen |
| Phasen einer Nacht | Überschneiden sich Phasen, gilt die genauere, und wach zählt nur, wo nichts schläft. So ergeben Tief, REM und Kern zusammen genau die Schlafdauer. Nach mehr als zwei Stunden Pause beginnt ein anderer Schlaf, etwa am Mittag. Er zählt zur Dauer, verschiebt aber nicht die Einschlafzeit | entschieden von Justin, 25.12.2026 |
| Lesezugang mit eigenem Schlüssel | Ein gestohlener Leseschlüssel soll nichts schreiben und der Schlüssel im Kurzbefehl nichts lesen können. Deshalb eine eigene Tabelle `read_keys` und ein anderer Anfang (`hr_`). Die Bremse zählt je Schlüssel in festen Abschnitten von zehn Minuten, ein Protokoll jedes Abrufs wäre mehr als nötig | entschieden von beiden, 25.12.2026 |
| Umfänge nur, wenn sicher selbst gemessen | Aus Fotos geschätzte und solche ohne vermerkte Herkunft liefert der Lesezugang nicht. So hält kein anderes Programm eine Schätzung für eine Messung | entschieden von Leandro, 25.12.2026 |
| Gewählte Uhr ändert nur Hinweise | Im Konto lässt sich Apple Watch oder Garmin wählen, ohne Auswahl bleibt alles wie vorher. Werte, Übertragungen und aktive Schlüssel verschwinden nie wegen der Auswahl. Sie steht in der Tabelle `settings` mit einer Zeile je Person, damit sie auf jedem Gerät gilt | entschieden von Leandro, 25.12.2026 |
| Empfang nimmt Teilmengen an | Ein unmöglicher Wert blockiert nicht die übrigen. Er wird abgelehnt und in der Antwort genannt | Entwurf |
| Person kommt aus dem Schlüssel | Das Datenpaket nennt keine Person, so kann niemand unter fremdem Namen senden | Entwurf |
| Import über eine eigene Adresse | Alte Health-Daten kommen über `/api/import`, nicht über den Empfang: Die Person kommt dort aus der Anmeldung, ein Schlüssel ist nicht nötig. Der Server schreibt mit `SUPABASE_SECRET_KEY`, weil angemeldete Personen Messwerte nur lesen dürfen. Ein Paket hat bis zu 2.000 Werte, damit die Bremse der Firewall reicht | Vorschlag, Leandro prüft |

## Weg einer Änderung (0.7)

1. Eigener Branch, zum Beispiel `l/0.5-empfang`, dann ein Pull Request.
2. GitHub führt `npm run check` aus, Vercel baut eine Vorschau.
3. Zusammenführen in `main`. Vercel stellt den neuen Stand danach von selbst online.

Ausprobiert am 22.12.2026 in beide Richtungen: Leandro hat Justins [Pull Request 2](https://github.com/Leosen03/health-tracker/pull/2) zusammengeführt, Justin die Pull Requests [4](https://github.com/Leosen03/health-tracker/pull/4) und [7](https://github.com/Leosen03/health-tracker/pull/7) von Leandro. Online sind Justins Web-App ([3](https://github.com/Leosen03/health-tracker/pull/3)) und Leandros Empfang (7).

Zahlen zu Supabase und das Verhalten von Vercel am 22.12.2026 auf den Anbieterseiten nachgelesen: [Supabase](https://supabase.com/pricing), [Vercel](https://vercel.com/docs/git), [Garmin](https://developer.garmin.com/gc-developer-program/personal/personal-faq/).
