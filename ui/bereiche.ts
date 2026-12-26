import type { IconName } from "./symbole";

export type Module = {
  slug: string;
  name: string;
  short: string;
  icon: IconName;
  color: string;
  stage: Stage;
  points: string[];
  source: string;
  /** Nur bei fertigen Modulen, deren Seite woanders liegt. Dann entfällt der Hinweis auf die Stufe. */
  href?: string;
  /** Die Seite hat einen eigenen Aufbau ohne den Rahmen der App. Dann lädt der Browser sie ganz normal. */
  standalone?: true;
};
export type Area = { name: string; href: string; icon: IconName; modules: Module[] };

const stages = {
  2: "Schlaf, Herz und Archiv",
  3: "Tagebuch und Gewohnheiten",
  4: "Training",
  5: "Ernährung",
  6: "Zu zweit",
  7: "Claude als Coach",
  8: "Labor und Gesundheitsakte",
  9: "Ausbau",
};
export type Stage = keyof typeof stages;
export const stageName = (stage: Stage) => stages[stage];

/**
 * Die Navigation und alles, was darunter liegt. Ein Modul bekommt seine echte Seite, indem man sie anlegt,
 * etwa `app/trends/schlaf/page.tsx`: Sie geht der Vorschauseite aus `[modul]` automatisch vor.
 */
export const areas: Area[] = [
  { name: "Heute", href: "/", icon: "sun", modules: [] },
  {
    name: "Trends", href: "/trends", icon: "chart", modules: [
      {
        slug: "schlaf", name: "Schlaf", short: "Phasen, Schlafkonto, Schlafzeiten", icon: "moon", color: "#5856d6", stage: 2, source: "Apple Watch und Garmin", href: "/trends/schlaf",
        points: ["Wie lange und wie regelmäßig du schläfst", "Tief-, Kern- und REM-Phasen", "Schlafdefizit über mehrere Tage"],
      },
      {
        slug: "herz", name: "Herz und Körper", short: "Ruhepuls und HRV", icon: "heart", color: "#d7263d", stage: 2, source: "Apple Watch und Garmin, soweit die Uhr sie misst", href: "/trends/herz",
        points: ["Ruhepuls mit deinem üblichen Bereich", "HRV im Vergleich mit deinem Schnitt", "Verlauf über Woche, Monat und Jahr"],
      },
      {
        slug: "gewicht", name: "Gewicht", short: "Verlauf, Fotos und Messungen", icon: "scale", color: "#a046b8", stage: 2, source: "Von Hand eingetragen", href: "/trends/gewicht", standalone: true,
        points: ["Gewichtsverlauf mit Ziel und Prognose", "Fotos im Vergleich", "Umfänge und geschätztes Körperfett"],
      },
      {
        slug: "archiv", href: "/trends/archiv", name: "Archiv", short: "Alle alten Health-Daten", icon: "archive", color: "#6e6e73", stage: 2, source: "Komplettexport aus Apple Health",
        points: ["Tages- und Stundenwerte aus allen Jahren", "In denselben Diagrammen wie die neuen Werte"],
      },
      {
        slug: "jahresrueckblick", name: "Jahresrückblick", short: "Rekorde und Entwicklung", icon: "star", color: "#b25e00", stage: 9, source: "Alle eigenen Werte",
        points: ["Rekorde des Jahres", "Entwicklung über zwölf Monate", "Die schönsten Trainings"],
      },
    ],
  },
  {
    name: "Eintragen", href: "/eintragen", icon: "plus", modules: [
      {
        slug: "tagebuch", name: "Tagebuch", short: "Stimmung, Energie, Notizen", icon: "book", color: "#b84f14", stage: 3, source: "Von Hand eingetragen", href: "/tagebuch",
        points: ["Stimmung, Energie und Stress", "Koffein und Alkohol", "Notiz und eigene Felder"],
      },
      {
        slug: "gewohnheiten", name: "Gewohnheiten", short: "Serien und Wochenziele", icon: "check", color: "#1a7f44", stage: 3, source: "Von Hand eingetragen", href: "/eintragen/gewohnheiten",
        points: ["Serien, die zeigen, wie lange du dranbleibst", "Ziele für die Woche", "Meilensteine"],
      },
      {
        slug: "atemuebung", name: "Atemübung", short: "Timer für ruhige Minuten", icon: "wind", color: "#1b7d92", stage: 3, source: "Timer in der App", href: "/eintragen/atemuebung",
        points: ["Timer für Atemübung und Meditation", "Das Ergebnis landet im Tagebuch"],
      },
      {
        slug: "training", name: "Training", short: "Pläne für Gym und Zuhause", icon: "dumbbell", color: "#bf4009", stage: 4, source: "Von Hand eingetragen, Laufstrecken aus dem Import", href: "/eintragen/training",
        points: ["Eigene Pläne mit Übungsliste", "Sätze, Gewichte und Pausentimer, auch ohne Internet", "Bestleistungen und Volumen pro Muskelgruppe"],
      },
      {
        slug: "ernaehrung", name: "Ernährung", short: "Essen, Wasser, Rezepte", icon: "fork", color: "#33801a", stage: 5, source: "Open Food Facts und eigene Einträge", href: "/eintragen/ernaehrung",
        points: ["Barcode scannen statt suchen", "Kalorien, Makros und Wasser mit eigenen Zielen", "Rezepte und Einkaufsliste"],
      },
    ],
  },
  {
    name: "Labor", href: "/labor", icon: "flask", modules: [
      {
        slug: "zusammenhaenge", name: "Zusammenhänge", short: "Zwei Werte nebeneinander", icon: "nodes", color: "#4745b8", stage: 8, source: "Eigene Werte und Wetter",
        points: ["Zwei Werte vergleichen, immer mit der Zahl der Tage", "Temperatur und Luftdruck als zusätzliche Werte", "Ein Hinweis, kein Beweis"],
      },
      {
        slug: "experimente", name: "Experimente", short: "Mit und ohne Änderung", icon: "split", color: "#00807a", stage: 8, source: "Eigene Werte",
        points: ["Eine Sache ändern und den Zeitraum festhalten", "Mit einem Zeitraum ohne die Änderung vergleichen"],
      },
      {
        slug: "coach", name: "Coach", short: "Claude beantwortet Fragen", icon: "chat", color: "#b4552d", stage: 7, source: "Eigene Tageswerte, nur zum Lesen",
        points: ["Ausgeschaltet, bis du ihn selbst einschaltest", "Wochenrückblick und Trainingsvorschlag", "Keine Diagnosen"],
      },
      {
        slug: "gesundheitsakte", name: "Gesundheitsakte", short: "Blutwerte, Medikamente, Termine", icon: "clipboard", color: "#c7254e", stage: 8, source: "Von Hand eingetragen",
        points: ["Blutwerte mit dem Referenzbereich aus dem Laborbericht", "Symptome, Medikamente, Impfungen und Termine", "PDF für den Arzt, Inhalte selbst ausgewählt"],
      },
    ],
  },
  {
    name: "Wir", href: "/wir", icon: "circles", modules: [
      {
        slug: "freigaben", name: "Freigaben", short: "Du entscheidest pro Messwert", icon: "lock", color: "#1b7d92", stage: 6, source: "Eigene Werte",
        points: ["Jeder Messwert einzeln", "Am Anfang ist alles aus", "Jederzeit zurücknehmbar"],
      },
      {
        slug: "vergleich", name: "Vergleich", short: "Freigegebene Werte nebeneinander", icon: "swap", color: "#5856d6", stage: 6, source: "Werte, die ihr beide freigegeben habt",
        points: ["Dieselben Tage, zwei Personen", "Nur was beide freigegeben haben"],
      },
      {
        slug: "challenges", name: "Challenges", short: "Gegeneinander und zusammen", icon: "trophy", color: "#b25e00", stage: 6, source: "Werte, die ihr beide freigegeben habt",
        points: ["Bestenliste", "Gemeinsame Ziele"],
      },
      {
        slug: "plaene", name: "Pläne und Rezepte", short: "Kopien für die andere Person", icon: "copy", color: "#2b7a4f", stage: 6, source: "Eigene Pläne und Rezepte",
        points: ["Trainingspläne und Rezepte als Kopie teilen", "Das Original bleibt unverändert"],
      },
    ],
  },
];

export const moduleHref = (area: Area, module: Module) => module.href ?? `${area.href}/${module.slug}`;

const isInside = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** Der Bereich, zu dem eine Adresse gehört. Das Konto gehört zu keinem. */
export const activeArea = (path: string) =>
  areas.find((area) => (area.href === "/" ? ["/", "/morgen", "/abend"].includes(path) : isInside(path, area.href)) || area.modules.some(({ href }) => href && isInside(path, href)));

export function findModule(areaHref: string, slug: string) {
  const area = areas.find(({ href }) => href === areaHref);
  const found = area?.modules.find((module) => module.slug === slug);
  return area && found ? { area, module: found } : undefined;
}
