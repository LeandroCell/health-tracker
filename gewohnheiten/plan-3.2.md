# Plan 3.2: Gewohnheiten und Ziele

> **Für Claude:** Aufgabe für Aufgabe mit `superpowers:executing-plans` umsetzen, Tests zuerst.

**Ziel:** Jeder legt eigene Gewohnheiten mit einem Wochenziel an, hakt sie mit einem Tipp ab und sieht Serie und Meilensteine.

**Aufbau:** Zwei neue Tabellen speichern nur Gewohnheiten und Haken. Serien, Wochenstand und Meilensteine rechnet `gewohnheiten/rechnen.ts` bei jedem Aufruf daraus aus, sie werden nie gespeichert. Der Browser spricht nur mit dem Server, der mit der Anmeldung der Person auf Supabase zugreift, wie im Tagebuch.

**Technik:** Next.js 16, React 19, TypeScript, Supabase, Vitest, Playwright. Keine neue Bibliothek.

**Grundlage:** `SPEC.md`, `tasks/todo.md` 3.2, `contracts/README.md`, `docs/decisions.md`

## Stand der Voraussetzungen

- 3.2 braucht laut `tasks/todo.md` die Aufgabe 2.5. Sie ist gebaut, ihre Abnahme fehlt noch. 3.2 wird also vorgezogen.
- Leandro muss den Tabellen zustimmen und sie anlegen (Aufgabe 0). Aufgabe 1 geht schon vorher.

## So sieht es aus

**Jahresringe:** Jede Gewohnheit ist eine leuchtende Scheibe, die wie ein Baum nach außen wächst.

```
Gewohnheiten                 [+]

        ( 12 Ringe,        )
        (  in der Mitte    )
        (       9          )
        ( Wochen in Folge  )

             Dehnen
       2 von 3 diese Woche
  Sa  So  Mo  Di  Mi  Do  Heute
  ●   ○   ●   ○   ○   ○    ◎

[ Ziel: 12 Wochen          noch 3 ]
[ Dehnen ] [ Kein Handy ] [ Lesen ]
```

- Ein Ring ist eine Woche, der äußerste die laufende. Er hat sieben Stücke, Montag beginnt oben. Ein Haken leuchtet, ältere Wochen werden nach innen dunkler.
- Eine Woche mit erreichtem Ziel ist ein geschlossener Ring: Auch ihre freien Tage sind zart gefärbt.
- Die Mitte ist der Knopf für heute und zeigt die Serie. Beim Tippen leuchtet das Stück auf, Funken steigen auf und eine Welle läuft durch die Ringe nach innen. Schließt sich die Woche, sprüht der ganze Ring.
- Die sieben Knöpfe darunter dienen zum Nachtragen. Kleine Scheiben unten wechseln die Gewohnheit.
- Jede Gewohnheit bekommt eine von sechs Farben nach ihrer Reihenfolge, dafür braucht es keine Spalte.
- Gezeichnet auf ein Canvas, ohne Bibliothek. Alles Wichtige steht auch als Text da. Bei „Bewegung reduzieren“ stehen die Ringe still, ohne Funken und Welle. Ist die Seite nicht zu sehen, wird nicht gezeichnet.
- „Heute“ bekommt einen Abschnitt „Heute abhaken“ mit den laufenden Gewohnheiten.

## Regeln

| Thema | Regel |
|---|---|
| Wochenziel | 1 bis 7 Tage pro Woche, 7 heißt täglich. Die Woche beginnt am Montag |
| Serie, täglich | Tage in Folge bis heute. Ist heute noch offen, zählt sie bis gestern |
| Serie, 1 bis 6 Tage | Wochen in Folge mit erreichtem Ziel. Ist die laufende Woche noch offen, zählt sie bis zur vorigen |
| Meilensteine | Täglich 7, 30, 100, 365 Tage. Sonst 4, 12, 26, 52 Wochen. Es zählt die längste Serie, einmal Erreichtes bleibt also nach einer Pause |
| Nachtragen | Die letzten sieben Tage samt heute, danach steht ein Tag fest |
| Tag | Der Kalendertag in der Zeitzone des Geräts. Nach Mitternacht beginnt der neue Tag |
| Anderes Wochenziel | Gilt auch für vergangene Wochen, die Serie kann sich dadurch ändern. Das steht im Formular |
| Anzahl | Höchstens 12 laufende Gewohnheiten |
| Beenden | Blendet die Gewohnheit aus, Haken bleiben, lässt sich zurücknehmen |
| Löschen | Entfernt Gewohnheit und Haken endgültig, mit Rückfrage |

## Feste Vorgaben

- Keine echten Daten in Tests, Bildern oder Protokollen, das Repo ist öffentlich.
- Keine Diagnosen, keine Empfehlungen, kein Tadel. Eine gerissene Serie heißt „Neue Serie“.
- Code Englisch, Texte und Dateinamen Deutsch. Tippflächen mindestens 44 Pixel, Kontrast mindestens 4,5:1.
- Justin ändert nur `gewohnheiten`, `heute`, `ui` und die Seite unter `app/eintragen`.

## Darauf besonders achten

1. Schnell zweimal tippen: Der letzte Stand gilt, kein Fehler, kein doppelter Haken (Aufgaben 2 und 3).
2. Die App bleibt über Mitternacht offen: Der Haken landet am angezeigten Tag, danach rückt die Reihe weiter (Aufgabe 3).
3. Gerät in einer anderen Zeitzone als der Server (Aufgaben 2 und 3).
4. Mehr als 1000 Haken: Nichts fehlt (Aufgabe 0, schon getestet).
5. Auf einem zweiten Gerät gelöschte Gewohnheit wird hier noch abgehakt: verständlicher Hinweis statt Fehlerseite (Aufgabe 2).

---

### Aufgabe 0: Tabellen (Leandro)

**Dateien:** `supabase/migrations/20270102000000_gewohnheiten.sql`, `gewohnheiten/tabellen.test.ts`

**Liefert:** `habits`, `habit_checks`, `my_habits()` → `[{ id, name, symbol, weekly_goal, created_at, archived_at, days: ["2026-01-15"] }]`

**Weicht von `contracts/README.md` ab:** Dort und in `docs/decisions.md` steht, dass Gewohnheiten in `entries` landen. Zwei eigene Tabellen sind besser, weil

- ein Haken pro Tag dann in der Datenbank eindeutig ist, auch bei doppeltem Senden,
- Haken nicht zwischen den Tagebucheinträgen auftauchen,
- Name und Wochenziel ohnehin einen eigenen Platz brauchen.

Stimmt Leandro nicht zu, wird Aufgabe 2 neu geplant. Aufgabe 1 bleibt gleich.

- [x] Vorschlag prüfen und zustimmen. Ergänzt: Bekommt eine Person eine neue Kennung, ziehen die Haken mit um (`on update cascade`)
- [x] `export_my_data()` und `delete_my_data()` bauen auf der Fassung von 1.13 auf, mit Leseschlüsseln und gewählter Uhr (Justin, 25.12.2026)
- [x] Datei nach `supabase/migrations/20270102000000_gewohnheiten.sql` verschoben, alle Tests nutzen sie
- [x] `supabase/sicherung.mjs`: in `TABLES` erst `{ name: "habits", order: "id" }`, dann `{ name: "habit_checks", order: "person_id,habit_id,day" }`. Die Reihenfolge ist wichtig, sonst scheitert das Zurückspielen am Verweis
- [x] `tests/unit/zugriffsrechte.test.ts`: beide Tabellen, ihre Rechte und `my_habits` ergänzen, `habits` vor `habit_checks`
- [x] `contracts/README.md` und `docs/decisions.md` anpassen, gemeinsam
- [ ] `npm run check` ist grün
- [ ] Sicherung machen, dann in `health-test` und `health-echt` ausführen, bevor Aufgabe 3 online geht
- [ ] Wöchentliche Sicherung mit dem neuen Skript laufen lassen

### Aufgabe 1: Serien rechnen (Justin, erledigt am 25.12.2026)

**Dateien:** `gewohnheiten/rechnen.ts`, `gewohnheiten/ringe.ts`, je mit Test

**Benutzt:** `shiftDay(day, days)` aus `heute/rechnen.ts`

**Liefert:**

```ts
export type Habit = { id: string; name: string; symbol: string; goal: number; days: string[]; archived: boolean };
export type Progress = {
  unit: "day" | "week";
  /** Haken in der laufenden Woche, bis heute. */
  week: number;
  streak: number;
  best: number;
  milestones: { at: number; reached: boolean }[];
  /** Nächster Meilenstein und wie viel bis dahin fehlt. Fehlt nach dem letzten. */
  next?: { at: number; missing: number };
};
export function weekStart(day: string): string;
export function progress(habit: Pick<Habit, "goal" | "days">, today: string): Progress;
```

`next` richtet sich nach der laufenden Serie, `reached` nach der längsten. Nach einer Pause ist also wieder der erste Meilenstein das nächste Ziel, obwohl er als erreicht stehen bleibt.

`ringe.ts` liefert `ringsOf(habit, today)` mit zwölf Ringen zu sieben Stücken und `placeOf(ring, piece)` mit ihrer Lage.

- [x] Tests schreiben und scheitern sehen:

| Test | Erwartet |
|---|---|
| ohne Haken | `week 0, streak 0, best 0`, nichts erreicht |
| täglich, drei Tage bis gestern, heute offen | `streak 3` |
| dieselben, heute abgehakt | `streak 4` |
| täglich, gestern fehlt, heute offen | `streak 0`, `best` bleibt |
| Ziel 3, zwei volle Wochen, laufende Woche bei 1 | `streak 2, week 1` |
| laufende Woche bei 3 | `streak 3` |
| Ziel 3, vorige Woche nur 2 | `streak 0` |
| Ziel 3, fünf Haken in einer Woche | zählt als eine Woche |
| Serie von 7, dann Pause | Meilenstein 7 bleibt erreicht, `next` rechnet neu ab 0 |
| nach 365 Tagen | `next` fehlt |
| Haken in der Zukunft und doppelte Tage | werden übergangen |
| Jahreswechsel, 29. Februar, 29. März und 25. Oktober 2026 | Serie reißt nicht |
| Sonntag und Montag | gehören zu verschiedenen Wochen |

- [x] Umsetzen, `npx vitest run gewohnheiten` ist grün, Commit

### Aufgabe 2: Laden und Speichern (Justin, gebaut am 25.12.2026)

Gebaut gegen den Tabellenvorschlag im Testserver. Online gehen darf es erst nach Aufgabe 0.

**Dateien:** `gewohnheiten/daten.ts`, `gewohnheiten/aktionen.ts`, `gewohnheiten/eingabe.ts`, `gewohnheiten/eingabe.test.ts`

**Benutzt:** `requirePerson`, `getAuthClient`, `answerInTime`, `explain` aus `konto`, `isTimeZone` aus `tagebuch/zeit.ts`, `isId` aus `tagebuch/eintrag.ts`, `localDay` aus `diagramme/zeitraum.ts`

**Liefert:**

```ts
// daten.ts
export function getHabits(): Promise<Habit[]>; // über rpc("my_habits")
// eingabe.ts
export const MAX_HABITS = 12;
export function parseHabit(draft: unknown): { habit: { id: string; name: string; symbol: string; weekly_goal: number } } | { error: string };
export function parseCheck(input: unknown, now: Date): { habitId: string; day: string; done: boolean } | { error: string };
// aktionen.ts
type Result = { error: string } | { done: true };
export async function saveHabit(draft: HabitDraft, isNew: boolean): Promise<Result>; // legt an, bei bekannter Kennung ändert es
export async function setCheck(input: { habitId: string; day: string; done: boolean; timeZone: string }): Promise<Result>;
export async function setArchived(id: string, archived: boolean): Promise<Result>;
export async function deleteHabit(id: string): Promise<Result>;
```

`setCheck` schickt immer den gewünschten Stand, nie „umschalten“. Doppelt gesendet (`23505`) gilt als Erfolg. Fehlt die Gewohnheit (`23503`), heißt es: „Diese Gewohnheit gibt es nicht mehr.“

- [x] Tests für `parseHabit`: Name aufgeräumt, leer, 40 und 41 Zeichen, Ziel 0, 1, 7, 8 und 2,5, unbekanntes Symbol
- [x] Tests für `parseCheck`: heute, vor sechs Tagen, vor sieben Tagen (abgelehnt), morgen (abgelehnt), 23:30 Uhr in Berlin gegen Tokio, unbekannte Zeitzone, kein gültiges Datum
- [x] Umsetzen, grün, Commit

### Aufgabe 3: Seite „Gewohnheiten“ (Justin, gebaut am 25.12.2026)

**Dateien:** `app/eintragen/gewohnheiten/page.tsx`, `gewohnheiten/ansicht.tsx`, `gewohnheiten/zeichnen.ts` (Canvas), `gewohnheiten/scheibe.tsx` (große und kleine Scheibe), `gewohnheiten/haken.ts` (Tag und Haken im Browser), `gewohnheiten/texte.ts`, `gewohnheiten/formular.tsx`, `gewohnheiten/meilensteine.tsx`, `gewohnheiten/gewohnheiten.module.css`, `ui/bereiche.ts` (`href` ergänzen), `ui/symbole.tsx` (fehlende Symbole), `tests/e2e/gewohnheiten.spec.ts`

**Benutzt:** `Page`, `Section`, `Empty`, `Button`, `Notice` aus `ui/bausteine.tsx`, das Blatt aus `ui/blatt.tsx`

Abhaken läuft über `useOptimistic`: Der Tag füllt sich sofort. Scheitert das Speichern, springt er zurück und ein Hinweis erklärt es. Jeder Tag ist ein Knopf mit `aria-pressed` und einem Namen wie „Dehnen, Montag, 12. Januar“.

- [x] Browser-Tests schreiben, auf `iphone` und `pc`:
  - leeres Konto zeigt eine Einladung und drei Vorschläge zum Antippen
  - anlegen, abhaken, neu laden: Haken und Wochenstand sind noch da
  - gestern nachtragen verlängert die Serie
  - zweimal schnell tippen endet ohne Haken, viermal ebenso
  - ohne Internet springt der Haken zurück und der Hinweis erscheint
  - bricht die Antwort nach dem Speichern ab, ändert ein zweiter Versuch nichts doppelt
  - Mitternacht mit gestellter Uhr (`page.clock`): Die Reihe rückt weiter. Nur die Anzeige, denn der Server hat seine eigene Uhr
  - Gerät in Tokio: Der Haken steht am Tag von Tokio
  - bearbeiten, beenden, zurückholen, löschen mit Rückfrage
  - die dreizehnte Gewohnheit wird erklärt und nicht angelegt
  - das Konto des anderen sieht nichts davon
  - ohne Anmeldung führt die Seite zur Anmeldung
  - lesbar in Hell und Dunkel bei 320 Pixeln und größter Schrift, bedienbar mit der Tastatur
  - „Bewegung reduzieren“ zeigt die Ringe ohne Bewegung: Zwei Bilder im Abstand sind gleich
- [x] Umsetzen, Bilder ansehen, grün, Commit

### Aufgabe 4: „Heute abhaken“ (Justin, gebaut am 25.12.2026)

**Dateien:** `gewohnheiten/heute.tsx`, `gewohnheiten/abhaken.tsx`, `heute/uebersicht.tsx`, `app/page.tsx`, `tests/e2e/gewohnheiten.spec.ts`

Der Abschnitt steht unter dem Hinweis für ungewöhnliche Werte und vor den Messwerten. `Overview` bekommt dafür `children`, `app/page.tsx` übergibt den Abschnitt in einem eigenen `Suspense`. Scheitert das Laden, fängt er den Fehler selbst ab und zeigt einen Hinweis, der Rest von „Heute“ bleibt stehen.

- [x] Browser-Tests: Haken in „Heute“ erscheint auch auf der Seite „Gewohnheiten“ und umgekehrt. Ohne laufende Gewohnheit fehlt der Abschnitt. Bei einer Störung bleibt „Heute“ benutzbar
- [x] Umsetzen, grün, Commit

### Aufgabe 5: Abschluss (Justin)

- [x] `npm run build`, dann Vitest, ESLint, TypeScript und Playwright vollständig
- [x] `tasks/todo.md`, README und Roadmap-Bild (`node docs/bilder/erzeugen.mjs`) nachziehen
- [ ] Pull Request, Leandro prüft, Test auf dem iPhone

## Nicht dabei

- Erinnerungen: kommen mit 3.3 (Leandro)
- Abzeichen für Rekorde: kommen mit 9.2 (Leandro)
- Haken von selbst, etwa „8.000 Schritte“ oder „vor Mitternacht im Bett“: Idee für `SPEC.md` unter „Später“
- Gemeinsame Gewohnheiten: Stufe 6
- Pausen für Urlaub oder Krankheit, die eine Serie schützen
