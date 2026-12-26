import type { Muscle } from "./muskeln";

export const equipment = {
  body: "Nur dein Körper", barbell: "Langhantel", dumbbell: "Kurzhanteln", machine: "Maschine", cable: "Kabel", frame: "Stange oder Barren", kettlebell: "Kettlebell", cardio: "Ausdauergerät",
} as const;
export type Equipment = keyof typeof equipment;

export type Exercise = {
  /** Bleibt für immer gleich: Pläne und später Sätze verweisen darauf. */
  key: string; name: string; equipment: Equipment; main: Muscle[]; support: Muscle[]; how: string;
  /** Gezählt in Sekunden statt in Wiederholungen. */
  timed?: true;
  /** Erst die eine, dann die andere Seite. */
  sides?: true;
  /** Aufwärmen und Dehnen zählen nicht zur Last. */
  group?: "warmup" | "stretch";
  easier?: string; harder?: string;
};

const x = (key: string, name: string, equipment: Equipment, main: Muscle[], support: Muscle[], how: string, more: Partial<Exercise> = {}): Exercise => ({ key, name, equipment, main, support, how, ...more });
const timed = true, sides = true;

export const catalog: Exercise[] = [
  // Brust
  x("bankdruecken", "Bankdrücken", "barbell", ["chest"], ["triceps", "shoulders"], "Schulterblätter zusammen, Füße fest am Boden. Stange zur unteren Brust senken und gerade nach oben drücken.", { easier: "brustpresse" }),
  x("schraegbankdruecken", "Schrägbankdrücken", "dumbbell", ["chest", "shoulders"], ["triceps"], "Bank leicht schräg stellen. Hanteln neben die obere Brust senken, dann nach oben zusammenführen."),
  x("brustpresse", "Brustpresse", "machine", ["chest"], ["triceps", "shoulders"], "Griffe auf Brusthöhe einstellen, Rücken bleibt am Polster. Nach vorn drücken und langsam zurück.", { harder: "bankdruecken" }),
  x("fliegende-kabel", "Fliegende am Kabel", "cable", ["chest"], ["shoulders"], "Arme leicht gebeugt lassen. Die Hände in einem weiten Bogen vor der Brust zusammenführen."),
  x("butterfly", "Butterfly", "machine", ["chest"], [], "Rücken ans Polster. Die Griffe vor der Brust zusammenführen, kurz halten, langsam öffnen."),
  x("dips", "Dips", "frame", ["chest", "triceps"], ["shoulders"], "Oberkörper leicht nach vorn neigen. Absenken, bis die Oberarme waagerecht sind, dann hochdrücken."),
  x("liegestuetze", "Liegestütze", "body", ["chest"], ["triceps", "shoulders", "abs"], "Hände etwas weiter als die Schultern, Körper gerade wie ein Brett. Brust bis kurz über den Boden senken.", { easier: "knie-liegestuetze", harder: "archer-liegestuetze" }),
  x("knie-liegestuetze", "Liegestütze auf den Knien", "body", ["chest"], ["triceps", "shoulders"], "Knie am Boden, von den Knien bis zum Kopf gerade bleiben. Brust senken und hochdrücken.", { harder: "liegestuetze" }),
  x("breite-liegestuetze", "Breite Liegestütze", "body", ["chest"], ["shoulders", "triceps"], "Hände deutlich weiter als die Schultern. Langsam senken, unten kurz halten.", { easier: "knie-liegestuetze", harder: "archer-liegestuetze" }),
  x("archer-liegestuetze", "Liegestütze zur Seite", "body", ["chest"], ["triceps", "shoulders", "abs"], "Hände sehr weit. Zu einer Hand hin absenken, der andere Arm streckt sich dabei.", { sides, easier: "breite-liegestuetze" }),
  // Schultern
  x("schulterdruecken", "Schulterdrücken", "dumbbell", ["shoulders"], ["triceps", "traps"], "Im Sitzen, Bauch fest. Hanteln von den Ohren nach oben drücken, ohne ins Hohlkreuz zu gehen."),
  x("ueberkopfdruecken", "Überkopfdrücken", "barbell", ["shoulders"], ["triceps", "traps", "abs"], "Im Stand, Gesäß und Bauch fest. Stange von den Schlüsselbeinen gerade über den Kopf drücken."),
  x("seitheben", "Seitheben", "dumbbell", ["shoulders"], ["traps"], "Arme leicht gebeugt. Seitlich bis auf Schulterhöhe heben und langsam senken, ohne Schwung."),
  x("seitheben-kabel", "Seitheben am Kabel", "cable", ["shoulders"], ["traps"], "Kabel läuft unten hinter dem Körper. Arm seitlich bis auf Schulterhöhe heben.", { sides }),
  x("frontheben", "Frontheben", "dumbbell", ["shoulders"], ["chest"], "Hanteln vor den Oberschenkeln. Gestreckt nach vorn bis auf Schulterhöhe heben."),
  x("pike-liegestuetze", "Pike-Liegestütze", "body", ["shoulders"], ["triceps", "chest"], "Hüfte weit nach oben, der Körper bildet ein Dreieck. Den Kopf zwischen die Hände senken und hochdrücken.", { easier: "schultertippen", harder: "hindu-liegestuetze" }),
  x("hindu-liegestuetze", "Hindu-Liegestütze", "body", ["shoulders", "chest"], ["triceps", "lowerBack"], "Aus dem Dreieck mit der Brust knapp über den Boden nach vorn tauchen, dann zurück ins Dreieck.", { easier: "pike-liegestuetze" }),
  x("schultertippen", "Schultertippen im Stütz", "body", ["shoulders", "abs"], ["obliques", "chest"], "Im hohen Stütz abwechselnd mit einer Hand die andere Schulter berühren. Die Hüfte bleibt ruhig.", { harder: "pike-liegestuetze" }),
  x("face-pull", "Face Pull", "cable", ["rearShoulders"], ["traps", "biceps"], "Seil auf Augenhöhe. Zum Gesicht ziehen, die Ellenbogen gehen nach außen, Daumen zeigen nach hinten."),
  x("reverse-fly", "Reverse Fly", "machine", ["rearShoulders"], ["traps"], "Brust ans Polster. Die Arme auf Schulterhöhe nach hinten öffnen, kurz halten."),
  // Rücken
  x("klimmzuege", "Klimmzüge", "frame", ["lats"], ["biceps", "rearShoulders", "forearms"], "Etwas weiter als schulterbreit greifen. Brust Richtung Stange ziehen, langsam ganz ablassen.", { easier: "latzug" }),
  x("latzug", "Latzug", "cable", ["lats"], ["biceps", "rearShoulders"], "Oberkörper fast aufrecht. Stange zur oberen Brust ziehen, die Ellenbogen führen nach unten.", { harder: "klimmzuege" }),
  x("rudern-langhantel", "Rudern mit Langhantel", "barbell", ["lats", "rearShoulders"], ["biceps", "lowerBack", "traps"], "Mit geradem Rücken vorbeugen. Stange zum Bauchnabel ziehen und kontrolliert ablassen."),
  x("rudern-kurzhantel", "Rudern mit Kurzhantel", "dumbbell", ["lats"], ["biceps", "rearShoulders"], "Eine Hand auf der Bank abstützen. Hantel zur Hüfte ziehen, der Oberkörper dreht nicht mit.", { sides }),
  x("rudern-kabel", "Rudern am Kabel", "cable", ["lats", "rearShoulders"], ["biceps", "traps"], "Aufrecht sitzen. Griff zum Bauch ziehen, die Schulterblätter zusammen, dann lang werden."),
  x("ueberzuege", "Überzüge am Kabel", "cable", ["lats"], ["triceps", "abs"], "Arme fast gestreckt. Stange von oben in einem Bogen zu den Oberschenkeln ziehen."),
  x("shrugs", "Shrugs", "dumbbell", ["traps"], ["forearms"], "Hanteln neben dem Körper. Schultern gerade zu den Ohren heben, kurz halten, langsam senken."),
  x("farmers-walk", "Farmers Walk", "dumbbell", ["forearms", "traps"], ["abs", "obliques", "calves"], "Schwere Hanteln neben dem Körper tragen. Aufrecht mit kleinen Schritten gehen.", { timed }),
  x("kreuzheben", "Kreuzheben", "barbell", ["lowerBack", "glutes", "hamstrings"], ["quads", "traps", "lats", "forearms"], "Stange nah am Schienbein, Rücken gerade. Mit den Beinen hochdrücken, bis du aufrecht stehst.", { easier: "rumaenisches-kreuzheben" }),
  x("rueckenstrecker", "Rückenstrecker", "machine", ["lowerBack"], ["glutes", "hamstrings"], "Hüfte am Polster. Mit geradem Rücken vorbeugen und wieder bis zur geraden Linie aufrichten."),
  x("superman", "Superman", "body", ["lowerBack"], ["glutes", "rearShoulders"], "Auf dem Bauch liegend Arme und Beine zugleich anheben. Zwei Sekunden halten, langsam ablegen.", { harder: "superman-zug" }),
  x("superman-zug", "Superman mit Zug", "body", ["lats", "lowerBack"], ["rearShoulders", "traps", "glutes"], "In Bauchlage die Brust anheben. Die gestreckten Arme zu den Rippen ziehen, als wäre dort eine Stange.", { easier: "superman" }),
  x("schneeengel", "Schneeengel in Bauchlage", "body", ["rearShoulders", "traps"], ["lats", "lowerBack"], "In Bauchlage die Arme knapp über dem Boden von oben im Bogen bis zur Hüfte führen und zurück."),
  x("ytw", "Y, T und W in Bauchlage", "body", ["rearShoulders", "traps"], ["shoulders", "lowerBack"], "Brust leicht anheben. Mit den Armen nacheinander ein Y, ein T und ein W formen, jedes kurz halten. Das zählt als eine Wiederholung."),
  x("ellenbogenrudern", "Ellenbogen in den Boden", "body", ["lats", "rearShoulders"], ["traps"], "Auf dem Rücken liegen, Ellenbogen neben den Rippen. Fest in den Boden drücken, bis sich die Brust hebt. Zwei Sekunden halten."),
  x("umgekehrter-stuetz", "Umgekehrter Stütz", "body", ["glutes", "rearShoulders"], ["triceps", "hamstrings", "lowerBack"], "Im Sitzen hinter dir abstützen, dann die Hüfte heben. Von den Fersen bis zu den Schultern gerade bleiben.", { timed, easier: "glute-bridge" }),
  // Arme
  x("curls-langhantel", "Curls mit Langhantel", "barbell", ["biceps"], ["forearms"], "Ellenbogen bleiben am Körper. Stange hochbeugen und langsam ganz ablassen."),
  x("curls-kurzhantel", "Curls mit Kurzhanteln", "dumbbell", ["biceps"], ["forearms"], "Beim Heben die Handfläche nach oben drehen. Oben kurz anspannen."),
  x("hammercurls", "Hammercurls", "dumbbell", ["biceps", "forearms"], [], "Die Daumen zeigen die ganze Zeit nach oben. Ohne Schwung beugen."),
  x("curls-kabel", "Curls am Kabel", "cable", ["biceps"], ["forearms"], "Einen Schritt vom Kabel weg. Beugen, ohne dass die Ellenbogen nach vorn wandern."),
  x("bein-curls", "Curls gegen dein Bein", "body", ["biceps"], ["forearms"], "Im Sitzen eine Hand unter den Oberschenkel legen. Das Bein hochziehen und mit dem Bein so stark dagegenhalten, dass es schwer bleibt.", { sides }),
  x("trizepsdruecken", "Trizepsdrücken am Kabel", "cable", ["triceps"], ["forearms"], "Oberarme bleiben am Körper. Nach unten drücken, bis die Arme gestreckt sind."),
  x("trizeps-ueber-kopf", "Trizeps über Kopf", "cable", ["triceps"], [], "Seil hinter dem Kopf halten. Nach vorn oben strecken, die Ellenbogen zeigen nach vorn."),
  x("stirndruecken", "Stirndrücken", "barbell", ["triceps"], [], "Auf der Bank die Stange zur Stirn senken. Nur die Unterarme bewegen sich."),
  x("enge-liegestuetze", "Enge Liegestütze", "body", ["triceps"], ["chest", "shoulders"], "Hände unter der Brust, Ellenbogen eng am Körper. Langsam senken und hochdrücken.", { easier: "knie-liegestuetze", harder: "diamant-liegestuetze" }),
  x("diamant-liegestuetze", "Diamant-Liegestütze", "body", ["triceps"], ["chest", "shoulders"], "Daumen und Zeigefinger bilden eine Raute unter der Brust. Ellenbogen bleiben eng.", { easier: "enge-liegestuetze" }),
  x("trizeps-boden", "Trizepsstrecken am Boden", "body", ["triceps"], ["abs", "shoulders"], "Im Unterarmstütz mit den Händen fest drücken, bis die Arme gestreckt sind. Langsam zurück auf die Unterarme.", { easier: "enge-liegestuetze" }),
  x("handgelenkcurls", "Handgelenkcurls", "dumbbell", ["forearms"], [], "Unterarme auf den Oberschenkeln ablegen. Nur die Handgelenke beugen und strecken."),
  x("fingerstuetz", "Handheben im Vierfüßler", "body", ["forearms"], ["shoulders"], "Auf Händen und Knien die Handballen heben, die Finger bleiben am Boden. Langsam senken."),
  // Bauch
  x("beinheben-haengend", "Beinheben im Hang", "frame", ["abs"], ["obliques", "forearms"], "An der Stange hängen. Die Beine ohne Schwung heben und das Becken einrollen."),
  x("kabelcrunch", "Crunch am Kabel", "cable", ["abs"], ["obliques"], "Auf den Knien, Seil neben dem Kopf. Den Oberkörper einrollen, die Hüfte bleibt stehen."),
  x("crunch", "Crunch", "body", ["abs"], [], "Auf dem Rücken, Knie gebeugt. Die Schulterblätter vom Boden lösen, der untere Rücken bleibt liegen.", { harder: "fahrrad-crunch" }),
  x("fahrrad-crunch", "Fahrrad-Crunch", "body", ["abs", "obliques"], [], "Abwechselnd den Ellenbogen zum gegenüberliegenden Knie führen, das andere Bein strecken.", { easier: "crunch" }),
  x("beinheben-liegend", "Beinheben im Liegen", "body", ["abs"], ["obliques"], "Rücken fest am Boden. Die gestreckten Beine heben und langsam bis kurz über den Boden senken.", { easier: "kaefer", harder: "klappmesser" }),
  x("klappmesser", "Klappmesser", "body", ["abs"], ["obliques"], "Aus der Rückenlage Arme und Beine zugleich heben, bis sie sich oben treffen.", { easier: "beinheben-liegend" }),
  x("unterarmstuetz", "Unterarmstütz", "body", ["abs"], ["obliques", "shoulders", "glutes"], "Ellenbogen unter den Schultern, Bauch und Gesäß fest. Der Körper bleibt gerade.", { timed, harder: "hohlhalte" }),
  x("hohlhalte", "Hohlkörper halten", "body", ["abs"], ["obliques"], "Auf dem Rücken Schultern und Beine leicht heben. Der untere Rücken drückt in den Boden.", { timed, easier: "unterarmstuetz" }),
  x("seitstuetz", "Seitstütz", "body", ["obliques"], ["abs", "shoulders", "glutes"], "Auf einem Unterarm, Füße übereinander. Die Hüfte oben halten.", { timed, sides }),
  x("kaefer", "Käfer", "body", ["abs"], ["obliques"], "Auf dem Rücken, Arme und Knie oben. Einen Arm und das andere Bein langsam absenken, der Rücken bleibt am Boden.", { sides, harder: "beinheben-liegend" }),
  x("russian-twist", "Russian Twist", "body", ["obliques"], ["abs"], "Im Sitzen leicht zurücklehnen. Den Oberkörper nach links und rechts drehen, die Brust dreht mit.", { sides }),
  x("bergsteiger", "Bergsteiger", "body", ["abs"], ["shoulders", "quads", "obliques"], "Im hohen Stütz die Knie schnell im Wechsel zur Brust ziehen. Die Hüfte bleibt unten.", { timed }),
  // Beine und Gesäß
  x("kniebeuge", "Kniebeuge", "barbell", ["quads", "glutes"], ["hamstrings", "lowerBack", "adductors"], "Stange auf dem oberen Rücken, Füße schulterbreit. Tief gehen, die Knie zeigen in Richtung der Zehen.", { easier: "goblet-squat", harder: "frontkniebeuge" }),
  x("frontkniebeuge", "Frontkniebeuge", "barbell", ["quads"], ["glutes", "abs", "lowerBack"], "Stange vorn auf den Schultern, Ellenbogen hoch. Aufrecht nach unten und wieder hoch.", { easier: "goblet-squat" }),
  x("goblet-squat", "Goblet Squat", "dumbbell", ["quads", "glutes"], ["adductors", "abs"], "Eine Hantel senkrecht vor der Brust halten. Tief zwischen die Knie setzen.", { harder: "kniebeuge" }),
  x("beinpresse", "Beinpresse", "machine", ["quads", "glutes"], ["hamstrings", "adductors"], "Füße schulterbreit auf die Platte. Tief senken, ohne dass sich das Becken löst, dann drücken."),
  x("beinstrecker", "Beinstrecker", "machine", ["quads"], [], "Knie auf Höhe der Drehachse. Strecken, oben kurz halten, langsam senken."),
  x("bulgarische-kniebeuge", "Bulgarische Kniebeuge", "dumbbell", ["quads", "glutes"], ["hamstrings", "adductors"], "Hinterer Fuß auf der Bank. Senkrecht nach unten und mit dem vorderen Bein hochdrücken.", { sides }),
  x("rumaenisches-kreuzheben", "Rumänisches Kreuzheben", "barbell", ["hamstrings", "glutes"], ["lowerBack", "forearms"], "Knie leicht gebeugt lassen. Hüfte nach hinten schieben, die Stange gleitet an den Beinen entlang.", { harder: "kreuzheben" }),
  x("beinbeuger", "Beinbeuger", "machine", ["hamstrings"], ["calves"], "Die Fersen zum Gesäß ziehen und langsam zurücklassen."),
  x("hueftstossen", "Hüftstoßen", "barbell", ["glutes"], ["hamstrings", "quads"], "Schultern auf der Bank, Stange auf der Hüfte. Hochdrücken, bis der Körper gerade ist.", { easier: "glute-bridge" }),
  x("abduktion", "Abduktion", "machine", ["glutes"], [], "Knie gegen die Polster nach außen drücken, kurz halten, langsam zurück."),
  x("adduktion", "Adduktion", "machine", ["adductors"], [], "Knie gegen den Widerstand zusammenführen, kurz halten, langsam öffnen."),
  x("kettlebell-swing", "Kettlebell Swing", "kettlebell", ["glutes", "hamstrings"], ["lowerBack", "shoulders"], "Die Hüfte schiebt nach hinten und schnellt nach vorn. Die Arme schwingen nur mit."),
  x("wadenheben-stehend", "Wadenheben im Stehen", "machine", ["calves"], [], "Fußballen auf die Kante. Ganz hoch, kurz halten, dann tief absenken."),
  x("wadenheben-sitzend", "Wadenheben im Sitzen", "machine", ["calves"], [], "Knie unter dem Polster. Langsam hoch und tief wieder ab."),
  x("luftkniebeuge", "Kniebeuge ohne Gewicht", "body", ["quads", "glutes"], ["adductors", "hamstrings"], "Füße schulterbreit, Arme nach vorn. Drei Sekunden nach unten, zügig wieder hoch.", { harder: "sprungkniebeuge" }),
  x("sprungkniebeuge", "Sprungkniebeuge", "body", ["quads", "glutes"], ["calves", "hamstrings"], "Tief gehen und kräftig abspringen. Weich auf dem ganzen Fuß landen.", { easier: "luftkniebeuge" }),
  x("ausfallschritt-zurueck", "Ausfallschritt zurück", "body", ["quads", "glutes"], ["hamstrings", "adductors"], "Einen großen Schritt nach hinten. Das hintere Knie fast bis zum Boden senken, vorn hochdrücken.", { sides, harder: "sprung-ausfallschritt" }),
  x("sprung-ausfallschritt", "Ausfallschritt im Sprung", "body", ["quads", "glutes"], ["calves", "hamstrings"], "Aus dem Ausfallschritt hochspringen und die Beine in der Luft wechseln.", { sides, easier: "ausfallschritt-zurueck" }),
  x("kosakenhocke", "Kosakenhocke", "body", ["adductors", "quads"], ["glutes", "hamstrings"], "Sehr breiter Stand. Zu einer Seite tief gehen, das andere Bein bleibt gestreckt.", { sides, easier: "sumo-kniebeuge" }),
  x("sumo-kniebeuge", "Sumo-Kniebeuge", "body", ["adductors", "glutes"], ["quads"], "Breiter Stand, Fußspitzen nach außen. Gerade nach unten, die Knie zeigen in Richtung der Zehen.", { harder: "kosakenhocke" }),
  x("tiefe-halten", "Unten halten", "body", ["quads"], ["glutes", "adductors"], "In die Kniebeuge gehen, bis die Oberschenkel waagerecht sind. Dort ruhig halten.", { timed }),
  x("glute-bridge", "Hüftheben am Boden", "body", ["glutes"], ["hamstrings"], "Auf dem Rücken, Füße nah am Gesäß. Hüfte heben, oben zwei Sekunden anspannen.", { harder: "glute-bridge-einbeinig" }),
  x("glute-bridge-einbeinig", "Hüftheben auf einem Bein", "body", ["glutes"], ["hamstrings", "lowerBack"], "Ein Bein gestreckt in die Luft. Die Hüfte mit dem anderen heben, das Becken bleibt gerade.", { sides, easier: "glute-bridge" }),
  x("brueckengang", "Brücke mit Schritten", "body", ["hamstrings"], ["glutes", "lowerBack"], "Aus der Brücke mit den Fersen in kleinen Schritten nach vorn und wieder zurück. Die Hüfte bleibt oben.", { easier: "glute-bridge" }),
  x("standwaage", "Standwaage", "body", ["hamstrings", "glutes"], ["lowerBack", "calves"], "Auf einem Bein mit geradem Rücken vorbeugen, das andere Bein geht nach hinten hoch.", { sides }),
  x("wadenheben-einbeinig", "Wadenheben auf einem Bein", "body", ["calves"], [], "Auf einem Bein ganz auf den Ballen, oben kurz halten. Drei Sekunden absenken.", { sides, easier: "wadenheben-frei" }),
  x("wadenheben-frei", "Wadenheben ohne Gewicht", "body", ["calves"], [], "Auf beiden Beinen ganz auf den Ballen, kurz halten, langsam senken.", { harder: "wadenheben-einbeinig" }),
  // Ganzer Körper
  x("burpees", "Burpees", "body", ["quads", "chest"], ["shoulders", "triceps", "abs", "calves"], "In die Hocke, zurück in den Stütz, eine Liegestütze, wieder in die Hocke und hochspringen."),
  x("baerengang", "Bärengang", "body", ["shoulders", "abs"], ["quads", "triceps"], "Auf Händen und Füßen, die Knie knapp über dem Boden. Mit kleinen Schritten vor und zurück.", { timed }),
  // Aufwärmen
  x("rudergeraet", "Rudergerät", "cardio", ["lats", "quads"], ["biceps", "hamstrings"], "Locker rudern. Du solltest dich dabei noch unterhalten können.", { timed, group: "warmup" }),
  x("fahrrad", "Fahrrad", "cardio", ["quads"], ["calves", "hamstrings"], "Locker treten und nach und nach etwas schneller werden.", { timed, group: "warmup" }),
  x("hampelmann", "Hampelmänner", "body", ["calves", "shoulders"], ["quads"], "In einem gleichmäßigen Tempo springen, die Arme gehen bis über den Kopf.", { timed, group: "warmup" }),
  x("knieheben", "Knieheben", "body", ["quads"], ["abs", "calves"], "Auf der Stelle laufen, die Knie bis zur Hüfte. Aufrecht bleiben.", { timed, group: "warmup" }),
  x("armkreisen", "Armkreisen", "body", ["shoulders"], ["rearShoulders"], "Erst kleine, dann große Kreise. Nach der Hälfte die Richtung wechseln.", { timed, group: "warmup" }),
  x("hueftkreisen", "Hüftkreisen", "body", ["glutes"], ["adductors"], "Auf einem Bein das andere Knie heben und in großen Kreisen führen.", { timed, sides, group: "warmup" }),
  x("raupe", "Raupe", "body", ["hamstrings", "shoulders"], ["abs"], "Vorbeugen, mit den Händen bis in den Stütz laufen und mit den Füßen hinterher.", { timed, group: "warmup" }),
  // Dehnen
  x("dehnen-brust", "Brust dehnen", "body", ["chest"], ["shoulders"], "Hände hinter dem Rücken verschränken, Arme strecken und die Brust öffnen.", { timed, group: "stretch" }),
  x("dehnen-ruecken", "Kindhaltung", "body", ["lats"], ["lowerBack"], "Auf die Fersen setzen und die Arme weit nach vorn legen. Ruhig atmen.", { timed, group: "stretch" }),
  x("dehnen-huefte", "Hüftbeuger dehnen", "body", ["quads"], ["glutes"], "Ein Knie am Boden, der andere Fuß vorn. Die Hüfte nach vorn schieben.", { timed, sides, group: "stretch" }),
  x("dehnen-hinten", "Beinrückseite dehnen", "body", ["hamstrings"], ["calves"], "Im Sitzen ein Bein strecken. Mit geradem Rücken nach vorn beugen.", { timed, sides, group: "stretch" }),
  x("dehnen-innen", "Schmetterling", "body", ["adductors"], [], "Im Sitzen die Fußsohlen aneinander. Die Knie sinken zur Seite.", { timed, group: "stretch" }),
];

const byKey = new Map(catalog.map((exercise) => [exercise.key, exercise]));
export const exerciseOf = (key: string) => byKey.get(key);

/** Ohne Groß- und Kleinschreibung, ohne Punkte über Umlauten. */
const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss");

/** Übungen zur Suche. Bei Muskeln zählt der Hauptmuskel, wer mehr der gewählten trifft, steht vorn. */
export function findExercises(list: Exercise[], { text = "", muscles = [], bodyOnly = false }: { text?: string; muscles?: Muscle[]; bodyOnly?: boolean }) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  const hits = ({ main }: Exercise) => muscles.filter((muscle) => main.includes(muscle)).length;
  return list
    .filter((exercise) => (!bodyOnly || exercise.equipment === "body") && words.every((word) => plain(exercise.name).includes(word)) && (!muscles.length || hits(exercise) > 0))
    .sort((a, b) => hits(b) - hits(a));
}
