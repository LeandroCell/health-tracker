# Plan 4.2: Trainings speichern und Gewichte je Satz

**Ziel:** Jedes Training bleibt gespeichert, mit Gewicht und Wiederholungen je Satz. Beim nächsten Mal steht schon da, was du zuletzt geschafft hast.

**Baut auf:** Uhr, Kalorien und Wochenplan aus 4.1 (`training/ablauf.ts`, `live.tsx`, `woche.ts`). Sie sind gebaut, es fehlen die Eingabe je Satz und das Speichern.

**Entscheidungen:**

- **Eine Tabelle statt mehrerer.** Ein Training wird am Ende in einem Zug gespeichert, die Sätze stehen als Liste darin. So kann kein halbes Training entstehen, und zweimal senden ergibt eine Zeile. Den Namen `workouts` nennt `contracts/README.md` schon.
- **Erst auf dem Gerät, dann auf dem Server.** Ohne Internet wartet das Training auf dem Gerät und geht später von selbst raus.
- **Eigene Pläne und Übungen aus 4.1 (Aufgaben 3 bis 6) kommen danach.** Gespeicherte Trainings bringen mehr, und 4.3 braucht sie.
- **Puls und Eintrag in Apple Health kommen von der Apple Watch** (Aufgabe 5, Wunsch von Justin vom 26.12.2026). Eine Webseite darf auf dem iPhone weder den Puls lesen noch in Health schreiben. Trainings, die nur auf der Uhr liefen, bleiben bei 4.4.

## So fühlt es sich an

1. Du tippst auf „Satz geschafft“. In der Pause stehen zwei Zahlen: Gewicht und Wiederholungen, vorausgefüllt vom letzten Mal, sonst mit der unteren Zahl aus dem Plan. Plus und Minus ändern sie, beim Gewicht in Schritten von 2,5 kg. Antippen erlaubt jede Zahl.
2. Übungen mit dem eigenen Körper fragen nur nach Wiederholungen. Sekunden-Übungen und Aufwärmen fragen nichts, die Zeit kommt von der Uhr.
3. Vor jedem Satz steht „Zuletzt 8 × 60 kg“. Hast du beim letzten Mal in allen Sätzen die obere Zahl geschafft, steht dort „Zeit für etwas mehr“, wie es der Plan ohnehin beschreibt.
4. Am Ende steht „Gespeichert“. Ohne Internet: „Wird gespeichert, sobald du wieder Netz hast“.
5. Auf der Trainingsseite kommt „Letzte Trainings“ dazu: Tag, Dauer, Kalorien, Sätze. Antippen zeigt alle Sätze. Löschen fragt nach.

## Regeln

| Was | Grenze |
|---|---|
| Gewicht | 0 bis 500 kg, zwei Nachkommastellen, leer bei eigenem Körper |
| Wiederholungen | 0 bis 200 |
| Sekunden je Satz | 1 bis 7200 |
| Sätze je Training | 1 bis 100 |
| Dauer | 1 Sekunde bis 12 Stunden |
| Kalorien | 0 bis 5000, leer ohne Körperdaten |
| Beginn | höchstens 90 Tage zurück und 5 Minuten voraus. So gehen wartende Trainings nicht verloren, wenn die Tabelle später kommt |

Ein übersprungener Satz wird nicht gespeichert. Ein Training ohne einen einzigen Satz auch nicht.

## Aufgabe 1: Tabelle (Justin baut und führt aus, entschieden von Justin am 26.12.2026)

**Dateien:** `supabase/migrations/20270109000000_trainings.sql`, `supabase/sicherung.mjs`, `konto/lesezugang.ts`, `contracts/`, `docs/`, `tests/unit/{zugriffsrechte,lesezugang,sicherung}.test.ts`

```sql
create table public.workouts (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  started_at timestamptz not null check (started_at >= '2000-01-01T00:00:00Z'),
  time_zone text not null check (char_length(time_zone) between 1 and 64 and (timestamptz '2026-01-01T00:00:00Z' at time zone time_zone) is not null),
  seconds integer not null check (seconds between 1 and 43200),
  -- Kopie des Namens, etwa „Oberkörper A“. Ändert sich der Plan später, bleiben alte Trainings, wie sie waren.
  name text not null check (char_length(name) between 1 and 60),
  program text not null check (program ~ '^[a-z]{1,20}$'),
  goal text not null check (goal in ('build', 'lose')),
  -- Geschätzt. Leer heißt unbekannt, nie 0.
  kcal integer check (kcal between 0 and 5000),
  -- Liste aus {exercise, set, reps?, weight?, seconds?, side?}. Die Einzelheiten prüft die App.
  sets jsonb not null check (jsonb_typeof(sets) = 'array' and jsonb_array_length(sets) between 1 and 100 and char_length(sets::text) <= 20000),
  created_at timestamptz not null default now()
);
create index workouts_person_time on public.workouts (person_id, started_at desc);
```

Rechte und Regeln wie bei `food_log`: Jede Person liest, legt an und löscht nur eigene Zeilen. Ändern ist nicht erlaubt. `export_my_data()`, `delete_my_data()` und die Sicherung kennen die Tabelle.

- [ ] Lesezugang und `contracts/` bleiben unverändert, bis beide zustimmen. `tests/unit/lesezugang.test.ts` führt die Tabelle so lange als bewusst ausgenommen
- [x] Tests: fremdes Training unsichtbar und unlöschbar, Person lässt sich nicht mitschicken, dieselbe Kennung zweimal ergibt eine Zeile, jede Grenze aus „Regeln“, Herunterladen, Löschen und Sicherung enthalten Trainings
- [ ] Sicherung machen, dann in `health-test`, später in `health-echt` ausführen, bevor die Seite online geht

## Aufgabe 2: Speichern und Warteschlange (Justin)

**Stand 26.12.2026: gebaut und getestet.** Die Vorschläge je Satz stehen in `training/saetze.ts`. Eingebaut in die Seiten ist noch nichts.

**Dateien:** `training/eingabe.ts` und `training/saetze.test.ts`, `training/aktionen.ts`, `training/daten.ts`, `training/warteschlange.ts` mit Test

```ts
export type DoneSet = { exercise: string; set: number; reps?: number; weight?: number; seconds?: number; side?: "links" | "rechts" };
export type Workout = { id: string; startedAt: string; timeZone: string; seconds: number; name: string; program: string; goal: Goal; kcal: number | null; sets: DoneSet[] };
export function parseWorkout(draft: unknown, now: Date): { workout: Workout } | { error: string };
export async function saveWorkout(draft: unknown): Promise<{ error: string } | { done: true }>;
export async function deleteWorkout(id: string): Promise<{ error: string } | { done: true }>;
export function getWorkouts(): Promise<Workout[]>; // neueste zuerst, höchstens 50
export function lastSets(workouts: Workout[], exercise: string): DoneSet[]; // das letzte Training mit dieser Übung
```

- [x] Tests für `parseWorkout`: jede Grenze mit erlaubtem und verbotenem Wert, unbekannte Übung, Gewicht mit Komma, leere Liste, fremde Felder
- [x] Tests für die Warteschlange: zwei Trainings ohne Netz, beide kommen genau einmal an. Lehnt der Server eines ab, blockiert es das andere nicht und verschwindet nicht still
- [x] Umsetzen, grün, Commit

## Aufgabe 3: Eingabe in der Pause (Justin)

**Hier geht es weiter.** In `live.tsx` bekommt `Saved` eine Kennung. Bei jedem Schritt läuft `fill()`, beim Übergang zu „fertig“ kommt das Training mit `add()` in die Warteschlange, und `deliver()` sendet. Die Tabelle gibt es noch in keinem Projekt.

**Dateien:** `training/ablauf.ts`, `training/satz.tsx`, `training/live.tsx`, `tests/e2e/training.spec.ts`

- [ ] Tests für `ablauf.ts`: Eingabe gehört zum richtigen Satz, auch nach „Auslassen“, Neuladen und wenn die Pause abläuft, bevor man getippt hat. Dann gilt der vorausgefüllte Wert
- [ ] Browser-Tests: vorausgefüllt vom letzten Mal, Plus und Minus, eigene Zahl mit Komma, nach dem letzten Satz noch änderbar, lesbar bei 320 Pixeln und größter Schrift, alles mit der Tastatur
- [ ] Umsetzen, Bilder ansehen, grün, Commit

## Aufgabe 4: Letzte Trainings (Justin)

**Dateien:** `training/verlauf.tsx`, `app/eintragen/training/page.tsx`, `app/eintragen/training/verlauf/[id]/page.tsx`, `tests/e2e/training.spec.ts`

- [ ] Browser-Tests: leeres Konto, Training erscheint nach dem Beenden, ohne Netz später, Zeitumstellung, löschen mit Nachfrage. Das Konto des anderen sieht nichts. Ohne die Tabelle bleibt der Plan nutzbar
- [ ] Umsetzen, Bilder ansehen, grün, Commit

## Aufgabe 5: Puls von der Apple Watch (Justin, Leandro prüft die Spalte)

**Ablauf:** „Training starten“ öffnet einen Kurzbefehl. Er startet auf der Watch „Traditionelles Krafttraining“. Die Watch misst den Puls durchgehend und legt das Training in Apple Health ab. Nach dem Ende schickt ein zweiter Kurzbefehl den Puls dieses Zeitraums an den Empfang, die App zeigt die Kurve zu den Sätzen. Gemessene Kalorien ersetzen die geschätzten.

**Zuerst klären, mit einem Test auf Justins iPhone.** Davon hängt der Rest ab:

- [x] Startet die Aktion „Training starten“ vom iPhone aus das Training auf der Watch? Ja, von Justin am 26.12.2026 getestet
- [x] Gibt es eine Automation für das Ende eines Trainings, die ohne Nachfrage läuft? Ja, „Ist beendet“. **Start und Automation bleiben getrennte Kurzbefehle:** Hängt die Startaktion an der Automation, startet nach jedem Ende sofort ein neues Training
- [ ] Wie lange nach dem Ende stehen Puls und Kalorien vollständig in Health auf dem iPhone?

**Danach:**

- [ ] Vorschlag für den Puls: Spalte `pulse jsonb` in `workouts`, höchstens ein Wert je fünf Sekunden, nur der Server schreibt sie. Zugeordnet wird über die Zeit
- [ ] Tests: Puls kommt vor dem Training an, danach, doppelt, mit Lücken, ohne passendes Training, vom anderen Konto
- [ ] Ohne Watch oder ohne Kurzbefehl läuft das Training wie bisher, mit geschätzten Kalorien

**Grenze:** Der Puls erscheint nach dem Training in der App, währenddessen auf der Watch. Live in der App ginge nur mit einer eigenen iPhone- oder Uhren-App oder über den Server eines fremden Anbieters. Beides schließt `SPEC.md` bisher aus oder müsste neu besprochen werden.

## Aufgabe 6: Abschluss (Justin)

- [ ] Volle Prüfung, `tasks/todo.md`, README und Bilder nachziehen
- [ ] Pull Request, Leandro prüft, Test auf dem iPhone mit einem echten Training

## Worauf wir beim Prüfen besonders achten

- Handy geht mitten im Training aus: Eingaben sind noch da.
- Training über Mitternacht: zählt zum Tag, an dem es begonnen hat, wie der Haken der Gewohnheit.
- Zwei Geräte: Beide Trainings bleiben, nichts überschreibt sich.
- Tippfehler wie 600 statt 60 kg: Die App lehnt ab 500 kg ab, darunter fragt sie bei mehr als dem Doppelten vom letzten Mal nach.
- Anderes Konto auf demselben Handy: sieht weder Verlauf noch wartende Trainings.

## Nicht dabei

- Bestleistungen, geschätztes Maximum und Verlauf je Übung: 4.3
- Trainings, die nur auf der Apple Watch liefen: 4.4
- Live-Puls in der App
- Aufwärmsätze, Supersätze und Gewichtsscheiben-Rechner: Ideen für `SPEC.md` unter „Später“
