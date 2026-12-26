import { useId } from "react";
import { type Drop, inkOf, outline, sizeOf } from "./tropfen";

/** Ringe von außen nach innen: Anteil am Radius und Farbe (0 dunkel, 1 kräftig, 2 hell). Dieselben wie auf dem Blatt. */
const rings = [[1, 0], [0.93, 1], [0.765, 2], [0.7, 1], [0.53, 0], [0.325, 2], [0.295, 1], [0.13, 0]] as const;

/** Ein Tropfen im Kleinen. Was er zeigt, steht immer als Text daneben. `full` lässt die Energie weg und füllt die Fläche. */
export function Mark({ mood, energy, stress, full = false }: Omit<Drop, "id"> & { full?: boolean }) {
  const id = useId();
  const ink = inkOf(mood);
  const size = full ? 1.15 : (1.15 * sizeOf(energy)) / sizeOf(5);
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <defs><path id={id} d={outline(stress)} /></defs>
      {rings.map(([share, tone]) => <use key={share} href={`#${id}`} fill={ink[tone]} transform={`scale(${(size * share).toFixed(3)})`} />)}
    </svg>
  );
}
