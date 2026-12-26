import { useId } from "react";
import { type Drop, inkOf, outline, sizeOf } from "./tropfen";

/** Ein Tropfen im Kleinen, aus demselben Glas wie auf dem Blatt. Was er zeigt, steht immer als Text daneben. `full` lässt die Energie weg und füllt die Fläche. */
export function Mark({ mood, energy, stress, full = false }: Omit<Drop, "id"> & { full?: boolean }) {
  const id = useId();
  const [deep, main, light] = inkOf(mood);
  const size = full ? 1.15 : (1.15 * sizeOf(energy)) / sizeOf(5);
  const shape = outline(stress);
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-glass`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="41">
          <stop offset="0.12" stopColor={deep} />
          <stop offset="0.68" stopColor={main} />
          <stop offset="1" stopColor={light} />
        </radialGradient>
        <radialGradient id={`${id}-light`} gradientUnits="userSpaceOnUse" cx="-15" cy="-21" r="17">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g transform={`scale(${size.toFixed(3)})`}>
        <path d={shape} fill={`url(#${id}-glass)`} />
        <path d={shape} fill="none" stroke={light} strokeOpacity="0.6" strokeWidth="4" transform="scale(0.62)" />
        <path d={shape} fill="none" stroke={light} strokeOpacity="0.4" strokeWidth="6" transform="scale(0.32)" />
        <path d={shape} fill={`url(#${id}-light)`} />
      </g>
    </svg>
  );
}
