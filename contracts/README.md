# contracts/: gemeinsames Datenformat

**Status:** Entwurf 0.1. Wird in Aufgabe 1.1 gemeinsam beschlossen. Änderungen nur per Pull Request, dem beide zustimmen.

Entspricht dem Ordner `shared` aus dem Vorschlag.

- [`openapi.json`](openapi.json): Schnittstellen zum Senden, `POST /api/ingest`, und zum Lesen, `GET /api/read`
- [`fixtures/`](fixtures): erfundene Beispieldaten für Kurzbefehl und Tests

Tabellen, Messwerte, Einheiten und Regeln stammen aus dem Vorschlag. Die Quelle als Teil der Eindeutigkeit, `manual`, die Schnittstelle, die Grenzwerte und die Schlafphasen sind Ergänzungen.

## Tabellen

| Tabelle | Inhalt | Eindeutig durch |
|---|---|---|
| `daily_metrics` | Ein Wert pro Tag, etwa Schritte oder Ruhepuls | Person, Tag, Messwert, Quelle |
| `health_values` | Alle weiteren Messwerte aus Health je Stunde und je Tag (`hour` 24): Anzahl, Summe, Minimum, Schnitt, Maximum | Person, Messwert, Tag, Stunde, Quelle |
| `health_requests` | Wonach der Server den Kurzbefehl gefragt hat, wann die Antwort kam und wie oft nichts kam | Person, Messwert, Tag |
| `sleep_segments` | Schlafphasen mit Beginn und Ende | Person, Beginn, Phase |
| `workouts` | Trainings von der Uhr und eigene | Person, Beginn, Art |
| `entries` | Tagebuch | Eigene Kennung |
| `foods` | Selbst angelegte Lebensmittel mit Nährwerten je 100 g oder ml | Eigene Kennung |
| `food_log` | Was jemand gegessen und getrunken hat, mit Menge und kopierten Nährwerten | Eigene Kennung |
| `nutrition_goals` | Eigene Tagesziele für kcal, Eiweiß, Fett, Kohlenhydrate und Wasser | Person |
| `recipes` | Eigene Rezepte mit Name und Zahl der Portionen | Eigene Kennung |
| `recipe_items` | Zutaten eines Rezepts mit Menge für alle Portionen und kopierten Nährwerten | Rezept, Stelle |
| `shopping_items` | Einkaufsliste: Name, auf Wunsch Menge mit Einheit, abgehakt oder nicht | Eigene Kennung |
| `habits` | Gewohnheiten mit Name, Symbol und Wochenziel | Eigene Kennung |
| `habit_checks` | Ein Haken pro Gewohnheit und Tag | Person, Gewohnheit, Tag |
| `entry_fields` | Eigene Felder für das Tagebuch: Name und Art (Zahl oder Ja/Nein) | Eigene Kennung |
| `sync_runs` | Jede Übertragung mit Zeit und Ergebnis | Eigene Kennung |
| `shares` | Wer wem welchen Wert zeigt | Person, Empfänger, Messwert |

Weitere Tabellen, etwa für Trainingssätze oder Blutwerte, kommen mit ihrer Stufe dazu.

## Messwerte

| Messwert | Einheit | Regel | Erlaubt (Entwurf) |
|---|---|---|---|
| `steps` | Anzahl | Tagessumme. Handy und Uhr dürfen nicht doppelt zählen | 1 bis 200.000 |
| `resting_hr` | Schläge pro Minute | Tageswert der Uhr | 20 bis 200 |
| `hrv_sdnn` | Millisekunden | Nur Apple: Schnitt aller Messungen des Tages | 1 bis 500 |
| `hrv_garmin` | Millisekunden | Nur Garmin: Schnitt der Nacht. Nicht mit `hrv_sdnn` vergleichbar | 1 bis 500 |
| `sleep_minutes` | Minuten | Nur Schlafphasen, ohne Wachzeit. Zählt zum Tag des Aufwachens | 1 bis 1.440 |
| `weight` | Kilogramm | Letzte Messung des Tages | 20 bis 400 |

## Regeln

- **Zeit:** Zeitpunkte in UTC, dazu die Zeitzone als Name (`Europe/Berlin`). Ein Tag richtet sich nach dem Ort, an dem man war.
- **Fehlende Werte** werden weggelassen, nie als 0 gesendet. Deshalb beginnen die erlaubten Bereiche über 0.
- **Quelle:** Jeder Wert merkt sich seine Quelle: `apple`, `garmin` oder `manual` (von Hand).
- **Zwei Quellen, ein Wert:** Beide bleiben gespeichert. Anzeige und Auswertung nehmen `manual` vor der Uhr. Diese Auswahl steht an genau einer Stelle im Code.
- **Nicht verfügbar:** Was Garmin nicht liefert, wird nicht gespeichert, nicht geschätzt und in der App so benannt.

## Empfang

- **Schlüssel** im Kopf der Anfrage: `Authorization: Bearer <Schlüssel>`. Die Person ergibt sich nur daraus. Ein Feld für die Person gibt es nicht, unbekannte Felder werden abgelehnt.
- **Nur Apple.** Garmin-Daten holt der Server selbst, sie laufen nicht über diese Adresse.
- **Stufe 0** sendet nur `dailyMetrics`. `sleepSegments` kommt ab 1.5 dazu.
- **Eine Nacht** geht am Ort von 18 bis 18 Uhr und zählt zum Tag des Aufwachens. Es zählt der Beginn jeder Phase, genau 18:00:00 gehört schon zur nächsten Nacht. Maßgeblich ist die Zeitzone der Übertragung. Wird eine Nacht nach einer Reise aus einer anderen Zeitzone erneut gesendet, kann sich ihre Dauer deshalb verschieben.
- **Schlafdauer:** Enthält eine Übertragung Schlafphasen für eine Nacht, berechnet der Server `sleep_minutes` daraus, auf ganze Minuten gerundet. Überschneiden sich Phasen, zählt die Zeit einmal. Der mitgeschickte Tageswert gilt nur, wenn dieselbe Übertragung keine Phasen für diese Nacht speichert. Eine spätere Übertragung ohne Phasen überschreibt die Dauer, die Phasen bleiben.
- **Schlafphasen ersetzen die ganze Nacht:** Kommen für eine Nacht Phasen an, verschwinden alle bisherigen Apple-Phasen dieser Nacht. Dafür reicht schon eine einzige Phase, eine Nacht gehört deshalb immer vollständig in eine Übertragung. Andere Nächte und andere Quellen bleiben unberührt. Phasen einer Nacht mit weniger als einer halben Minute oder mehr als 24 Stunden Schlaf, also auch nur mit Wachzeit, werden nicht gespeichert und ändern nichts.
- **Doppelt senden** ist ausdrücklich erlaubt. Derselbe Datensatz wird überschrieben. Weglassen löscht nichts, außer bei Phasen einer gesendeten Nacht.
- **Unmöglicher Wert:** Nur dieser Eintrag wird abgelehnt und in `rejected` genannt, die übrigen werden gespeichert (Antwort 200).
- **Unmögliche Phase:** Endet eine Phase nicht nach ihrem Beginn, dauert sie über 24 Stunden oder liegt sie in der Zukunft, wird ihre ganze Nacht abgelehnt. Die übrigen Phasen dieser Nacht stehen mit `NIGHT_INCOMPLETE` in `rejected`, die gespeicherte Nacht bleibt vollständig.
- **Falsche Form:** Die ganze Übertragung wird abgelehnt (422), nichts wird gespeichert.
- **Was fehlt:** `GET /api/ingest/next?timeZone=…` nennt mit demselben Schlüssel den nächsten Tag, der noch fehlt, höchstens sieben Tage zurück. `0` ist der Schlaf der letzten Nacht, `null` heißt, dass nichts fehlt. Die Antwort enthält keine Messwerte. Ab 1.7.
- **Messwerte verlangen:** Schickt der Kurzbefehl `version=5` oder höher mit, kann die Antwort `read` enthalten: Namen von Messwerten, dazu `readDaysAgo` (für welchen Tag) und `readAs` (Aufbau). Der Kurzbefehl schickt jeden davon einzeln und unverändert an `POST /api/ingest/health`, gerechnet wird auf dem Server. Zuerst verlangt der Empfang `Sleep`. Fehlt sonst nichts, kommen die Messwerte aus `empfang/messwerte.ts` dran, höchstens vier je Start. Fehlen einer der letzten sieben Nächte die Phasen, holt er sie auch dann nach, wenn `daysAgo` null ist.
- **Aufbau von `/api/ingest/health`:** Reiner Text, weil Kurzbefehle Anführungszeichen in Gerätenamen nicht maskieren. Kopfzeilen `type`, `day`, `timeZone` und `as`, eine Leerzeile, dann die Messungen mit Beginn, Ende, Wert, Einheit und Quelle. Bei `rows` steht eine Messung je Zeile, getrennt durch Tabulatoren. Bei `columns` stehen die fünf Spalten untereinander, jede nach einer Zeile `---`.
- **Nichts zu speichern** ist dort kein Fehler (200, `acceptedCount` 0): keine Messung an dem Tag oder ein Messwert, den der Server nicht kennt.
- **Weitere Messwerte über `/api/ingest/health`:** Eine Übertragung ersetzt den ganzen Tag dieses Messwerts, `acceptedCount` zählt die Stunden mit Werten. Ohne Messungen bleibt Gespeichertes stehen. Der Server rechnet in eine feste Einheit um, bei einer unbekannten Einheit oder unlesbaren Zahl speichert er von diesem Tag nichts. Wer zwischen zwei Übertragungen desselben Tages die Zeitzone wechselt, kann Stunden am Rand des Tages verlieren. Bei Summen wie Kalorien gilt die Uhr, das iPhone füllt nur Lücken.
- **Schlaf über `/api/ingest/health`:** Gespeichert wird nur die Nacht von `day`, andere Nächte im Paket fallen weg. „Im Bett“ ist keine Phase, unbekannte Phasennamen zählen als `unspecified`.
- **Fehler** haben immer die Form `{ "error": { "code", "message" } }` und enthalten nie gesendete Werte.

## Lesezugang

Ab 1.12. Ein eigenes Programm, etwa ein Dashboard, holt damit alle Daten der Person ab, auch Tagebuch, Notizen und Gewohnheiten. Ändern kann es nichts.

`GET /api/read?from=2026-01-14&to=2026-01-15` mit `Authorization: Bearer <Leseschlüssel>`

- **Eigener Schlüssel:** Er beginnt mit `hr_`, entsteht auf der Seite „Konto“ und lässt sich dort sperren. Der Schlüssel für den Kurzbefehl (`ht_`) kann nicht lesen, der Leseschlüssel nicht senden.
- **Person:** Sie ergibt sich nur aus dem Schlüssel. Andere Angaben als `from` und `to` werden abgelehnt.
- **Zeitraum:** Beide Tage sind Pflicht und zählen mit, höchstens 400 Tage. Die Antwort enthält immer den ganzen Zeitraum. Das Programm ersetzt damit seine Kopie, so kommen auch Änderungen und gelöschte Werte an.
- **`dailyMetrics`:** Höchstens ein Wert pro Tag und Messwert, nach der Regel „von Hand vor der Uhr“. `source` nennt die Quelle.
- **`sleepSegments`:** Alle Phasen der Nächte, deren Tag des Aufwachens im Zeitraum liegt. Maßgeblich ist die gespeicherte Zeitzone der Phase. Gibt es eine Nacht aus zwei Quellen, stehen beide da.
- **`weightEntries`:** Gewicht in Kilogramm. `measurements` enthält nur Umfänge in Zentimetern, die sicher selbst gemessen sind. Aus Fotos geschätzte und solche ohne vermerkte Herkunft stehen in `weightDetails`.
- **`weightGoal`:** Das Zielgewicht, `null` ohne Angabe. Steht es im Tracker auf „automatisch“, folgt es aus der Größe.
- **`otherDailyMetrics`:** Tageswerte, die nicht in `dailyMetrics` stehen: von der Uhr, wenn ein Handwert gilt, und von Garmin neben einem Wert von Apple, dazu `weight`, falls es eine Uhr geschickt hat.
- **`healthValues`:** Weitere Messwerte aus Health, je Tag und Messwert zusammengefasst. In `values` steht jede Stunde mit Messungen, `hour` 24 ist der ganze Tag. `total` ist nur bei Mengen wie Kalorien sinnvoll, sonst `average`.
- **`weightDetails`:** Zu jedem Eintrag aus `weightEntries` die Notiz, die übrigen Umfänge mit `origin` (`photo` ist eine Schätzung, `unknown` ohne vermerkte Herkunft), Messlinien und Einschätzung. `weightProfile` enthält Größe, Alter und ob das Ziel automatisch folgt.
- **`diaryEntries`:** Tagebuch samt Notizen. `day` ist der Tag am Ort des Eintrags. `custom` enthält die eigenen Felder unter ihrer Kennung aus `diaryFields`.
- **`habits` und `habitChecks`:** Gewohnheiten und ihre Haken im Zeitraum.
- **`foodLog`:** Gegessenes und Getrunkenes. Die Nährwerte gelten je 100 g oder 100 ml und nicht für `amount`. `day` ist der Tag am Ort des Eintrags. Ein eingetragenes Rezept steht mit jeder Zutat in einer eigenen Zeile. Diese Zeilen haben denselben `recipe` (Name) und dieselbe `recipeLogId`, sonst sind beide `null`.
- **`recipes`:** Eigene Rezepte. `ingredients` nennt jede Zutat mit der Menge für alle `portions` zusammen und den Nährwerten je 100 g oder 100 ml. Name und Nährwerte sind eine Kopie vom Speichern, sie ändern sich nicht mit dem Produkt.
- **`shoppingItems`:** Die Einkaufsliste. `amount` und `unit` sind beide da oder beide `null`, `done` heißt abgehakt.
- **Unabhängig vom Zeitraum** kommen `habits`, `diaryFields`, `foods` (eigene Lebensmittel), `recipes` und `shoppingItems` immer vollständig, auch beendete Gewohnheiten und entfernte Tagebuchfelder. Endgültig Gelöschtes fehlt. Ebenso `weightProfile`, `weightGoal`, `nutritionGoals` und `settings` (Uhr und Erinnerung).
- **Nie enthalten:** Fotos, Schlüssel, E-Mail, Geräte für Mitteilungen, Technisches wie Übertragungen und alles vom anderen Konto.
- **Größe:** Bei 400 Tagen mit allen Stundenwerten sind es rund 15 MB, bei sieben Tagen unter 0,3 MB. Supabase erlaubt im Gratis-Tarif 5 GB im Monat. Ein Programm holt deshalb nur selten alles und sonst die letzten Tage.
- **Fehlende Werte** fehlen in der Liste und sind nie 0. Ohne Werte sind die Listen leer.
- **Neue Bereiche** kommen als neue Felder dazu. Das Programm übergeht Felder, die es nicht kennt. `schemaVersion` steigt nur, wenn sich ein vorhandenes Feld ändert.
- **Bremse:** Höchstens 60 Abrufe je Schlüssel in zehn Minuten, danach 429. Die zehn Minuten beginnen mit dem ersten Abruf.
- **Fehler:** 401 Schlüssel fehlt, falsch oder gesperrt, immer mit derselben Antwort. 422 falscher Zeitraum oder unbekannte Angabe.
- **Von Server zu Server:** Webseiten anderer Adressen können die Antwort im Browser nicht lesen. Sie wird nirgends zwischengespeichert.

## Beispieldaten

Alle Zahlen sind erfunden.

| Datei | Schema |
|---|---|
| `ingest-request.json` | `IngestRequest`, Stufe 0 |
| `ingest-request-sleep.json` | `IngestRequest` mit Schlafphasen, ab 1.5 |
| `ingest-request-impossible.json` | `IngestRequest`, richtige Form, unmöglicher Ruhepuls |
| `ingest-response.json` | `IngestResponse`, Antwort auf `ingest-request.json` |
| `ingest-response-partial.json` | `IngestResponse`, Antwort auf `ingest-request-impossible.json` |
| `read-response.json` | `ReadResponse`, Antwort von `GET /api/read` |
| `error-unauthorized.json` | `Error` bei 401 |
