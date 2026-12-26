# Plan 4.1: Übungen und Pläne

> **Für Claude:** Aufgabe für Aufgabe mit `superpowers:executing-plans` umsetzen, Tests zuerst.

**Ziel:** Jeder findet Übungen nach Muskel, legt eigene Übungen an und baut daraus Trainingspläne mit Sätzen, Wiederholungen und Pausen.

**Aufbau:** Die mitgelieferten Übungen stehen im Code, eigene Übungen und Pläne in drei neuen Tabellen. Welche Muskeln ein Plan trainiert, rechnet `training/last.ts` jedes Mal aus. Ein gemeinsames Körpermodell aus Zahlen liefert die gezeichnete Figur, die einfache Figur ohne Grafikkarte und die Tippflächen.

**Technik:** Next.js 16, React 19, TypeScript, Supabase, WebGL, Vitest, Playwright. Keine neue Bibliothek.

**Grundlage:** `SPEC.md`, `tasks/todo.md` 4.1, `contracts/README.md`, `docs/decisions.md`

## Stand am 26.12.2026

Gebaut ist der Teil ohne Tabellen: Aufgaben 1, 2 und 5. Auf Justins Wunsch gibt es statt drei Vorlagen zwei fertige Programme mit je vier Tagen, „Gym“ und „Zuhause“ (nur der eigene Körper), dazu Aufwärmen, Dehnen und gut 100 statt 60 Übungen. Die Seite „Training“ zeigt diese Programme, bis eigene Pläne dazukommen. Aufwärmen und Dehnen zählen nicht zur Glut. Offen sind die Aufgaben 3, 4, 6 und 7.

## Stand der Voraussetzungen

- 4.1 braucht 3.4. Die ist gebaut, ihre Abnahme fehlt noch. 4.1 wird also vorgezogen.
- **Reihenfolge der Tabellen:** Leandros Dateien `20270106…` bis `20270108…` (5.2 und 5.3) ändern dieselben Funktionen `export_my_data()`, `delete_my_data()` und `read_values()`. Die Datei für 4.1 kommt deshalb danach und baut auf ihnen auf. Aufgaben 1 und 2 gehen vorher.
- Leandro muss den Tabellen zustimmen (Aufgabe 3).

## So sieht es aus

**Glühende Muskeln:** Ein Körper aus dunklem Glas, von vorn und von hinten. Was ein Plan trainiert, glüht von Dunkelrot über Orange bis Hellgelb.

```
Training                          [+]
 +--------------------------------+
 |     (vorn)        (hinten)     |
 |      Brust und Latissimus      |
 |            glühen              |
 |         Oberkörper A           |
 |      6 Übungen, 19 Sätze       |
 |             ━ • •              |
 +--------------------------------+
 (1) Bankdrücken      4 × 6–8, Pause 2:00
 (2) Klimmzüge        4 × 6–10, Pause 2:00
 [ Plan bearbeiten ]  [ Alle Übungen ]
```

- **Training** (`/eintragen/training`): Wischen oder Tippen auf die Punkte wechselt den Plan. Die Glut wandert dabei von Muskel zu Muskel. Darunter stehen die Übungen in ihrer Reihenfolge.
- **Übungen** (`…/uebungen`): Tippen auf einen Muskel filtert die Liste, die Knöpfe darunter tun dasselbe. Dazu eine Suche nach Namen.
- **Eine Übung** (`…/uebungen/[key]`): Hauptmuskeln glühen hell, helfende dunkelrot. Darunter Gerät, eine kurze Erklärung in eigenen Worten und „In einen Plan“.
- **Plan bearbeiten** (`…/plan/[id]`): Name, Übungen hinzufügen, entfernen und mit „nach oben“ und „nach unten“ ordnen. Die Figur glüht beim Zusammenstellen mit.
- Ein leeres Konto sieht die beiden fertigen Programme. „Als eigenen Plan übernehmen“ öffnet den fertig ausgefüllten Editor, gespeichert wird erst mit „Speichern“.
- Alles, was die Figur zeigt, steht auch als Text da. Bei „Bewegung reduzieren“ wechselt die Glut ohne Übergang. Steht das Bild still, wird nicht gezeichnet. Ohne Grafikkarte erscheint eine flache Figur aus denselben Formen.

„Training starten“ kommt mit 4.2. Bis dahin gibt es dafür keinen Knopf.

## Regeln

| Thema | Regel |
|---|---|
| Muskelgruppen | 16: Brust, Schultern, hintere Schultern, Nacken, Latissimus, unterer Rücken, Bizeps, Trizeps, Unterarme, Bauch, seitlicher Bauch, Gesäß, Oberschenkel vorn, Oberschenkel hinten, Oberschenkel innen, Waden |
| Übung | 1 bis 4 Hauptmuskeln, 0 bis 6 helfende, keiner doppelt. Gerät: Langhantel, Kurzhantel, Maschine, Kabel, Körpergewicht, Kettlebell, Band, Anderes |
| Art | Gezählt in Wiederholungen oder in Sekunden, etwa beim Unterarmstütz |
| Mitgelieferte Übungen | Lassen sich nicht ändern. Ihre Kennung bleibt für immer gleich, denn Pläne und später Sätze verweisen darauf |
| Eigene Übungen | Höchstens 100. Entfernen blendet sie aus der Liste aus, in Plänen bleiben sie stehen und lassen sich zurückholen |
| Pläne | Höchstens 20, Name bis 40 Zeichen, je 1 bis 20 Übungen, jede Übung einmal |
| Vorgaben je Übung | 1 bis 10 Sätze, von–bis 1 bis 100 Wiederholungen oder 5 bis 600 Sekunden, Pause 0 bis 600 Sekunden in Schritten von 15 |
| Vorausgefüllt | 3 Sätze, 8 bis 12 Wiederholungen oder 30 bis 60 Sekunden, 90 Sekunden Pause. Nur ein Startwert, keine Empfehlung |
| Glut im Plan | Ein Satz zählt für Hauptmuskeln 1, für helfende 0,5. Der stärkste Muskel im Plan leuchtet voll, die anderen im Verhältnis dazu |
| Glut bei einer Übung | Haupt 1, helfend 0,42 |
| Zwei Geräte zugleich | Der zuletzt gespeicherte Stand eines Plans gilt ganz, gemischt wird nie |
| Plan löschen | Endgültig, mit Rückfrage. Aufgezeichnete Trainings (4.2) behalten ihre eigene Kopie |

## Feste Vorgaben

- Keine echten Daten in Tests, Bildern oder Protokollen, das Repo ist öffentlich.
- Keine Trainings- oder Gesundheitsberatung. Erklärungen beschreiben nur den Ablauf und sind selbst geschrieben, nicht übernommen.
- Code Englisch, Texte und Dateinamen Deutsch. Tippflächen mindestens 44 Pixel, Kontrast mindestens 4,5:1.
- Justin ändert nur `training`, `ui`, die Seiten unter `app/eintragen/training` und Tests. `supabase`, `konto` und `contracts` nur in Aufgabe 3, nach Leandros Ja.

## Darauf besonders achten

1. „Speichern“ zweimal getippt oder Antwort verloren: Es bleibt ein Plan (Aufgabe 4).
2. Ein Plan verweist auf eine Übung, die diese App-Fassung nicht kennt: Er bleibt lesbar mit „Unbekannte Übung“, und Speichern wirft nichts still weg (Aufgaben 1 und 4).
3. Speichern bricht mittendrin ab: Der alte Plan ist noch vollständig da (Aufgabe 3).
4. Ungespeicherte Änderungen beim Verlassen: Rückfrage statt stillem Verlust (Aufgabe 6).
5. Kleine Muskeln lassen sich am Handy schwer treffen: Es zählt der nächste Muskel bis 22 Pixel Abstand, und jeder ist auch als Knopf da (Aufgaben 2 und 5).

---

### Aufgabe 1: Übungen und Last (Justin)

**Dateien:** `training/muskeln.ts`, `training/uebungen.ts`, `training/last.ts`, je mit Test

**Liefert:**

```ts
// muskeln.ts
export const muscles: Record<Muscle, string>; // chest: "Brust", …
export type Muscle = "chest" | "shoulders" | "rearShoulders" | "traps" | "lats" | "lowerBack" | "biceps" | "triceps"
  | "forearms" | "abs" | "obliques" | "glutes" | "quads" | "hamstrings" | "adductors" | "calves";
// uebungen.ts
export type Exercise = { key: string; name: string; equipment: Equipment; kind: "reps" | "seconds"; main: Muscle[]; support: Muscle[]; how: string; own: boolean; archived: boolean };
export const catalog: Exercise[];
export function findExercises(list: Exercise[], filter: { text: string; muscles: Muscle[] }): Exercise[];
// last.ts
export type PlanItem = { exercise: string; sets: number; from: number; to: number; rest: number };
export function planLoad(items: PlanItem[], exercises: Exercise[]): Partial<Record<Muscle, number>>; // 0 bis 1
export function exerciseLoad(exercise: Exercise): Partial<Record<Muscle, number>>;
```

Mitgeliefert werden gut 100 Übungen, darunter: Bankdrücken, Schrägbankdrücken, Brustpresse, Fliegende, Liegestütze, Dips, Schulterdrücken, Seitheben, Frontheben, Reverse Fly, Face Pull, Shrugs, Klimmzüge, Latzug, Rudern (Langhantel, Kurzhantel, Kabel, Maschine), Überzüge, Kreuzheben, Rückenstrecker, Good Morning, Curls (Langhantel, Kurzhantel, Hammer, Kabel, Scott), Trizepsdrücken, Stirndrücken, Trizeps über Kopf, enges Bankdrücken, Handgelenkcurls, Farmers Walk, Crunch, Beinheben, Unterarmstütz, Seitstütz, Russian Twist, Kabelcrunch, Kniebeuge, Frontkniebeuge, Goblet Squat, Sumo-Kniebeuge, Beinpresse, Ausfallschritte, Bulgarische Kniebeuge, Beinstrecker, Beinbeuger, rumänisches Kreuzheben, Hüftstoßen, Glute Bridge, Abduktion, Adduktion, Wadenheben stehend und sitzend, Kettlebell Swing, Step-up, Wandsitzen.

- [x] Tests schreiben und scheitern sehen:

| Test | Erwartet |
|---|---|
| jede Kennung | eindeutig, nur `a–z`, `0–9` und `-`, höchstens 40 Zeichen |
| Liste aller veröffentlichten Kennungen | keine fehlt. Eine zu entfernen macht den Test rot |
| jeder Muskel | in mindestens zwei Übungen Hauptmuskel |
| Haupt und helfend | nie derselbe Muskel, Grenzen eingehalten |
| Suche „bank“, „BANK“, „drucken“ | findet „Bankdrücken“, Groß und klein und Umlaute sind egal |
| zwei Muskeln gewählt | Übungen, die einen davon hauptsächlich treffen, die mit beiden zuerst |
| Bankdrücken 4 Sätze, Trizepsdrücken 2 Sätze | Brust 1, Trizeps 1 (4 × 0,5 + 2 = 4) |
| leerer Plan, unbekannte Kennung | keine Last, kein Fehler |

- [x] Umsetzen, `npx vitest run training` ist grün, Commit

### Aufgabe 2: Die Figur (Justin)

**Dateien:** `training/koerper.ts` mit Test, `training/figur.tsx`, `training/figur.module.css`

**Benutzt:** `prepare(canvas, fragment)` aus `ui/grafik.ts`

**Liefert:**

```ts
// koerper.ts: Einheit ist eine Kopfhöhe, die Mitte liegt bei x = 0, die linke Hälfte wird gespiegelt
export type Shape = { side: "front" | "back"; muscle: Muscle | null; from: [number, number]; to: [number, number]; radius: [number, number]; twist: number };
export const shapes: Shape[];
/** Muskel an der Stelle, sonst der nächste innerhalb von `reach`. */
export function muscleAt(side: "front" | "back", x: number, y: number, reach: number): Muscle | null;
// figur.tsx
export function Body(props: { load: Partial<Record<Muscle, number>>; onPick?: (muscle: Muscle) => void }): ReactNode;
export function SmallBody(props: { load: Partial<Record<Muscle, number>> }): ReactNode; // flach, als SVG
```

Startwerte für Formen und Licht stehen im Entwurf `private/entwurf-4.1.html` (nur auf Justins PC). Der Shader entsteht aus `shapes`, damit Bild und Tippfläche nie auseinanderlaufen. Ablauf und Aufräumen wie bei der Scheibe in `ernaehrung/scheibe.tsx`: verlorene Grafikkarte, Größe, Sichtbarkeit.

- [x] Tests: Jeder der 16 Muskeln hat mindestens eine Form. Die Mitte jeder Form ergibt ihren Muskel, links und rechts. Neben dem Körper kommt `null`, knapp neben den Unterarmen der Unterarm
- [x] Umsetzen, Bilder in 320, 390 und 1280 Pixeln ansehen, Commit

### Aufgabe 3: Tabellen (Justin schlägt vor, Leandro prüft und führt aus)

**Dateien:** `supabase/migrations/20270109000000_training.sql`, `supabase/sicherung.mjs`, `konto/lesezugang.ts`, `contracts/`, `docs/`, `tests/unit/zugriffsrechte.test.ts`, `tests/unit/lesezugang.test.ts`, `tests/unit/sicherung.test.ts`

| Tabelle | Spalten |
|---|---|
| `exercises` | `id`, `person_id`, `name`, `equipment`, `kind`, `main_muscles text[]`, `support_muscles text[]`, `created_at`, `archived_at` |
| `training_plans` | `id`, `person_id`, `name`, `created_at` |
| `training_plan_items` | `person_id`, `plan_id`, `position`, `catalog_key` oder `exercise_id` (genau eins), `sets`, `target_from`, `target_to`, `rest_seconds` |

- `my_training()` liefert Übungen und Pläne in einer Abfrage, `save_training_plan(p_id, p_name, p_items jsonb)` ersetzt Name und Übungen eines Plans in einem Zug.
- Rechte, Regeln und Verweise mit Person wie bei `habits` und `recipes`. Grenzen aus „Regeln“ prüft auch die Datenbank.
- Vorschlag für den Lesezugang: Eigene Übungen und Pläne gehören dazu, weil er alle eigenen Daten liefern soll.

- [ ] Leandro stimmt Tabellen, Lesezugang und Änderung an `contracts/` zu
- [ ] Tests: fremder Plan unsichtbar und unveränderbar, fremde Übung lässt sich nicht einbauen, dieselbe Kennung zweimal ergibt einen Plan, ein ungültiger Eintrag lässt den alten Plan vollständig stehen, Herunterladen, Löschen und Sicherung kennen alle drei Tabellen
- [ ] Umsetzen, grün, Commit
- [ ] Sicherung machen, dann in `health-test`, später in `health-echt` ausführen, bevor die Seite online geht

### Aufgabe 4: Laden und Speichern (Justin)

**Dateien:** `training/daten.ts`, `training/eingabe.ts` mit Test, `training/aktionen.ts`

**Benutzt:** `requirePerson`, `getAuthClient`, `answerInTime`, `explain` aus `konto`, `isId` aus `tagebuch/eintrag.ts`

**Liefert:**

```ts
export type Plan = { id: string; name: string; items: PlanItem[] };
export function getTraining(): Promise<{ exercises: Exercise[]; plans: Plan[] }>; // Katalog und eigene zusammen
export function parsePlan(draft: unknown, known: Set<string>): { plan: Plan } | { error: string; item?: number };
export function parseExercise(draft: unknown): { exercise: OwnExercise } | { error: string };
type Result = { error: string } | { done: true };
export async function savePlan(draft: unknown, isNew: boolean): Promise<Result>;
export async function deletePlan(id: string): Promise<Result>;
export async function saveExercise(draft: unknown, isNew: boolean): Promise<Result>;
export async function setExerciseArchived(id: string, archived: boolean): Promise<Result>;
```

- [ ] Tests für `parsePlan`: jede Grenze aus „Regeln“ mit erlaubtem und verbotenem Wert, von größer als bis, doppelte Übung, leerer Plan, Sekunden statt Wiederholungen. Eine Kennung, die schon im gespeicherten Plan stand, bleibt erlaubt, auch wenn die App sie nicht kennt
- [ ] Tests für `parseExercise`: Name aufgeräumt, leer, 40 und 41 Zeichen, unbekannter Muskel, Muskel doppelt, fünf Hauptmuskeln
- [ ] Umsetzen, grün, Commit

### Aufgabe 5: Training und Übungen ansehen (Justin)

**Dateien:** `app/eintragen/training/page.tsx`, `app/eintragen/training/uebungen/page.tsx`, `app/eintragen/training/uebungen/[key]/page.tsx`, `training/programm.tsx`, `training/uebungsliste.tsx`, `training/training.module.css`, `ui/bereiche.ts` (`href` ergänzen), `tests/e2e/training.spec.ts`

- [x] Browser-Tests auf `iphone` und `pc`: leeres Konto zeigt beide Programme, Plan wechseln per Punkt, Wischen und Tastatur, Muskel antippen filtert die Liste und setzt den Knopf, Suche ohne Treffer bietet „Eigene Übung anlegen“, ohne Anmeldung zur Anmeldung, Störung zeigt einen Hinweis, lesbar in Hell und Dunkel bei 320 Pixeln und größter Schrift, „Bewegung reduzieren“ hält das Bild an, ohne Grafikkarte erscheint die flache Figur
- [x] Umsetzen, Bilder ansehen, grün, Commit

### Aufgabe 6: Pläne und eigene Übungen bearbeiten (Justin)

**Dateien:** `app/eintragen/training/plan/[id]/page.tsx`, `app/eintragen/training/uebungen/neu/page.tsx`, `training/plan-formular.tsx`, `training/uebung-formular.tsx`, `tests/e2e/training.spec.ts`

- [ ] Test: Jeder Tag aus `training/programme.ts` besteht `parsePlan`
- [ ] Browser-Tests: Plan aus einem Programm und von Grund auf anlegen, ordnen nur mit Tastatur, neu laden, alles noch da. Zweimal schnell „Speichern“ ergibt einen Plan. Ohne Internet bleibt die Eingabe stehen und ein Hinweis erscheint. Geht die Antwort verloren, legt der zweite Versuch nichts doppelt an. Verlassen mit Änderungen fragt nach. Eigene Übung anlegen, einbauen, entfernen, der Plan zeigt sie weiter. Das Konto des anderen sieht nichts davon
- [ ] Umsetzen, Bilder ansehen, grün, Commit

### Aufgabe 7: Abschluss (Justin)

- [ ] `npm run build`, dann Vitest, ESLint, TypeScript und Playwright vollständig
- [ ] `tasks/todo.md`, README und Bilder nachziehen
- [ ] Pull Request, Leandro prüft, Test auf dem iPhone

## Vorgezogen auf Wunsch von Justin (26.12.2026)

Alles ohne neue Tabellen, gebaut und automatisch getestet:

- **Ziel:** „Muskeln aufbauen“ oder „Abnehmen“ (`training/ziel.ts`). Zum Abnehmen bleiben die Übungen, die Pausen werden kürzer, mit Gerät steigen die Wiederholungen, und vor dem Dehnen kommt Ausdauer. Die Wahl liegt auf dem Gerät.
- **Vormachen:** 38 Übungen als Video aus der freien Datenbank wger (CC BY-SA 4.0, siehe `public/uebungen/LIZENZ.md`), die übrigen 64 macht eine gezeichnete Figur vor (`training/bewegungen.ts`, `skelett.ts`, `zeichnung.ts`).
- **Trainieren mit Uhr:** Sätze, Pausen und Sekunden-Übungen laufen durch, mit Ton in den letzten drei Sekunden (`training/ablauf.ts`, `live.tsx`). Der Stand liegt auf dem Gerät, übersteht Neuladen und braucht nach dem Laden kein Internet.
- **Tage und Dauer:** ein bis sieben Wochentage und 20 bis 90 Minuten (`training/woche.ts`). Bei ein oder zwei Tagen ist jedes Training für den ganzen Körper, sonst laufen die vier Tage reihum weiter. Gekürzt wird hinten, die wichtigsten Übungen bleiben. Die Wahl liegt auf dem Gerät.
- **Kalorien:** geschätzt aus Übungen, Dauer und den Angaben im Gewicht-Tab (`training/kalorien.ts`), ohne Herzfrequenz. Zu sehen vorher, während des Trainings und danach. Fehlt das Gewicht, lässt es sich beim Training eintragen und bleibt auf dem Gerät.
- **Offenes Training:** Es läuft nur weiter, wenn Plan, Tag, Ziel und Dauer dieselben sind. Sonst startet das gewählte, und das offene steht als Angebot darüber.
- **Gewohnheit:** Gewohnheiten mit der Hantel haken sich ab, sobald mindestens die Hälfte der Kraftsätze geschafft ist.

Noch nicht dabei, weil es Tabellen braucht: Training und Kalorien dauerhaft speichern, Gewichte je Satz (4.2, 4.3).

## Nicht dabei

- Gewichte je Satz eintragen und Trainings speichern: 4.2
- Bestleistungen und Volumen über die Zeit: 4.3
- Pläne an den anderen als Kopie geben: 6.5
- Feste Wochentage und Erinnerungen, Supersätze, Aufwärmsätze: Ideen für `SPEC.md` unter „Später“
