# Entscheidungen

„Vorschlag“ heißt: steht in Justins Vorschlag vom 22.12.2026 und gilt, sobald beide zustimmen.

| Thema | Entscheidung und Grund | Stand |
|---|---|---|
| Repo | Privat, im Konto von Leandro (@LeandroCell). **Weicht vom Vorschlag ab**, dort lag GitHub bei Justin. Folge für Vercel: Punkt A in `offene-fragen.md` | entschieden, 22.12.2026 |
| Web-App statt iPhone-App | Eine iPhone-App kostet 99 $ pro Jahr oder läuft nach sieben Tagen ab. Die Web-App ist kostenlos, kann Mitteilungen senden und ist am PC das Dashboard | Vorschlag |
| Datenbank | Supabase in der EU, ein Projekt zum Testen und eines für echte Daten. Mehr als zwei aktive Projekte erlaubt der Gratis-Tarif nicht | Vorschlag |
| Nur Tages- und Stundenwerte | Hält uns unter den Gratis-Grenzen (500 MB Datenbank je Projekt, 1 GB Dateien) und sammelt weniger Daten | Vorschlag |
| Apple-HRV und Garmin-HRV getrennt | Unterschiedlich gemessen und nicht vergleichbar, deshalb `hrv_sdnn` und `hrv_garmin` | Vorschlag |
| Eigene Sicherung | Wöchentlich, verschlüsselt, auf Leandros PC. Der Gratis-Tarif von Supabase enthält keine automatischen Sicherungen | Vorschlag |
| Kein Datum in der Roadmap | Tempo noch unbekannt, Schätzung nach Stufe 1 | Vorschlag |
| Ordner `contracts/` statt `shared/` | Gleicher Zweck wie `shared` im Vorschlag, Aufbau wie in unserem Projekt `chess-coach` | Entwurf |
| Empfang nimmt Teilmengen an | Ein unmöglicher Wert blockiert nicht die übrigen. Er wird abgelehnt und in der Antwort genannt | Entwurf |
| Person kommt aus dem Schlüssel | Das Datenpaket nennt keine Person, so kann niemand unter fremdem Namen senden | Entwurf |

Zahlen zu Supabase und das Verhalten von Vercel am 22.12.2026 auf den Anbieterseiten nachgelesen: [Supabase](https://supabase.com/pricing), [Vercel](https://vercel.com/docs/git), [Garmin](https://developer.garmin.com/gc-developer-program/personal/personal-faq/).
