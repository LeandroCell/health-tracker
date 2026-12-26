export const muscles = {
  chest: "Brust", shoulders: "Schultern", rearShoulders: "Hintere Schultern", traps: "Nacken", lats: "Latissimus", lowerBack: "Unterer Rücken",
  biceps: "Bizeps", triceps: "Trizeps", forearms: "Unterarme", abs: "Bauch", obliques: "Seitlicher Bauch",
  glutes: "Gesäß", quads: "Oberschenkel vorn", hamstrings: "Oberschenkel hinten", adductors: "Oberschenkel innen", calves: "Waden",
} as const;
export type Muscle = keyof typeof muscles;
export const muscleKeys = Object.keys(muscles) as Muscle[];
/** Wie stark ein Muskel glüht, von 0 bis 1. */
export type Load = Partial<Record<Muscle, number>>;
