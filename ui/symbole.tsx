// Eigene Symbole auf einem Raster von 24 Punkten, alle mit derselben Strichstärke.
const icons = {
  // Bereiche
  sun: <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.6v1.9M12 19.5v1.9M2.6 12h1.9M19.5 12h1.9M5.4 5.4l1.3 1.3M17.3 17.3l1.3 1.3M5.4 18.6l1.3-1.3M17.3 6.7l1.3-1.3" /></>,
  chart: <><rect x="3.4" y="12.5" width="4.2" height="8" rx="1.3" /><rect x="9.9" y="3.5" width="4.2" height="17" rx="1.3" /><rect x="16.4" y="8" width="4.2" height="12.5" rx="1.3" /></>,
  plus: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  flask: <><path d="M9 3h6M10.2 3v6.3L4.9 18a2 2 0 0 0 1.7 3h10.8a2 2 0 0 0 1.7-3l-5.3-8.7V3" /><path d="M7.4 14.4h9.2" /></>,
  circles: <><circle cx="8.6" cy="12" r="6" /><circle cx="15.4" cy="12" r="6" /></>,
  person: <><circle cx="12" cy="8" r="4.2" /><path d="M4.2 20.6c.8-3.9 3.9-6.1 7.8-6.1s7 2.2 7.8 6.1" /></>,
  // Module
  moon: <path d="M20.2 14.4A8.4 8.4 0 0 1 9.6 3.8a8.6 8.6 0 1 0 10.6 10.6z" />,
  heart: <path d="M12 20.4S3.8 15.7 3.8 9.7A4.5 4.5 0 0 1 12 7.2a4.5 4.5 0 0 1 8.2 2.5c0 6-8.2 10.7-8.2 10.7z" />,
  scale: <><rect x="3.4" y="3.4" width="17.2" height="17.2" rx="4.4" /><path d="M7.4 10.2a6.3 6.3 0 0 1 9.2 0L14.3 13H9.7zM12 13l1.1-3" /></>,
  archive: <><rect x="3" y="4" width="18" height="4.6" rx="1.5" /><path d="M4.8 8.6v9.4a2 2 0 0 0 2 2h10.4a2 2 0 0 0 2-2V8.6M10 12.6h4" /></>,
  star: <path d="M12 3.4l2.6 5.4 6 .8-4.4 4.1 1.1 5.9L12 16.7l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z" />,
  book: <path d="M12 6.6C10 5.1 7.2 4.6 3.8 4.9v13c3.4-.3 6.2.2 8.2 1.7 2-1.5 4.8-2 8.2-1.7v-13c-3.4-.3-6.2.2-8.2 1.7zM12 6.6v13" />,
  check: <><circle cx="12" cy="12" r="9" /><path d="M7.9 12.4l2.8 2.7 5.4-5.6" /></>,
  wind: <path d="M3 9.2h10.4a2.7 2.7 0 1 0-2.6-3.5M3 13h15.2a2.7 2.7 0 1 1-2.6 3.5M3 16.8h7.2a2.1 2.1 0 1 1-2 2.8" />,
  dumbbell: <path d="M7 6.6v10.8M17 6.6v10.8M3.8 9.4v5.2M20.2 9.4v5.2M7 12h10" />,
  fork: <path d="M6 3v5.4a3 3 0 0 0 6 0V3M9 3v18M17.8 21V3c-2.2 1.3-3.3 4.2-3.3 7.6 0 1.6 1.1 2.6 3.3 2.6" />,
  nodes: <><circle cx="6.2" cy="17" r="3" /><circle cx="17.8" cy="7" r="3" /><path d="M8.5 15.1l7-6.2" /></>,
  split: <><rect x="3.2" y="4.6" width="17.6" height="14.8" rx="3.4" /><path d="M12 4.6v14.8M6.6 12h2.2M15.2 12h2.2M16.3 10.9v2.2" /></>,
  chat: <path d="M5.2 4.4h13.6a2.2 2.2 0 0 1 2.2 2.2v8.2a2.2 2.2 0 0 1-2.2 2.2h-7.2L7 20.6V17H5.2A2.2 2.2 0 0 1 3 14.8V6.6a2.2 2.2 0 0 1 2.2-2.2zM7.8 9h8.4M7.8 12.4h5" />,
  clipboard: <><rect x="4.8" y="4.6" width="14.4" height="16.4" rx="2.6" /><path d="M9 4.6v-.4A1.6 1.6 0 0 1 10.6 2.6h2.8A1.6 1.6 0 0 1 15 4.2v.4M12 10v6M9 13h6" /></>,
  lock: <><rect x="4.8" y="10.4" width="14.4" height="10.2" rx="2.6" /><path d="M8 10.4V7.6a4 4 0 0 1 8 0v2.8" /></>,
  swap: <path d="M4 8.4h14.6M15 4.8l3.6 3.6L15 12M20 15.6H5.4M9 12l-3.6 3.6L9 19.2" />,
  trophy: <path d="M7.4 3.8h9.2v5.6a4.6 4.6 0 0 1-9.2 0zM7.4 5.4H4.2c0 3.1 1.1 5 3.6 5.4M16.6 5.4h3.2c0 3.1-1.1 5-3.6 5.4M12 14v3M8.2 20.4h7.6c0-2-1.5-3.4-3.8-3.4s-3.8 1.4-3.8 3.4z" />,
  copy: <><rect x="8.4" y="8.4" width="12.2" height="12.2" rx="2.6" /><path d="M5.6 15.6a2.2 2.2 0 0 1-2.2-2.2V5.6a2.2 2.2 0 0 1 2.2-2.2h7.8a2.2 2.2 0 0 1 2.2 2.2" /></>,
  // Gewohnheiten
  drop: <path d="M12 3.2c3.4 3.9 6.3 7.3 6.3 10.9a6.3 6.3 0 0 1-12.6 0c0-3.6 2.9-7 6.3-10.9zM9 14.4a3.1 3.1 0 0 0 2.6 3" />,
  leaf: <path d="M20 4c.6 8.8-3.2 14.4-9.4 14.4a5.6 5.6 0 0 1-5.6-5.6C5 7.2 11 4.2 20 4zM4 20.6c1.8-4.6 4.8-7.9 9.2-10" />,
  pen: <path d="M4.4 19.6l1-4.3L16 4.7a2.1 2.1 0 0 1 3 0l.3.3a2.1 2.1 0 0 1 0 3L8.7 18.6zM14 6.7l3.3 3.3" />,
  phone: <><rect x="6.6" y="2.8" width="10.8" height="18.4" rx="2.8" /><path d="M10.6 18.2h2.8" /></>,
  music: <><path d="M9.2 17.6V6.2l10-2.4v11.4" /><ellipse cx="6.8" cy="17.6" rx="2.4" ry="2.2" /><ellipse cx="16.8" cy="15.2" rx="2.4" ry="2.2" /></>,
  // Messwerte
  pulse: <path d="M2.8 12h4l2.6-6.8 4.8 13.6L16.8 12h4.4" />,
  steps: <><ellipse cx="7.8" cy="7.4" rx="2.8" ry="4" /><ellipse cx="7.8" cy="15" rx="1.9" ry="1.7" /><ellipse cx="16.2" cy="10.4" rx="2.8" ry="4" /><ellipse cx="16.2" cy="18" rx="1.9" ry="1.7" /></>,
  sync: <path d="M4.4 11.6a7.7 7.7 0 0 1 13.4-4.8l1.8 2M19.6 4.4v4.4h-4.4M19.6 12.4a7.7 7.7 0 0 1-13.4 4.8l-1.8-2M4.4 19.6v-4.4h4.4" />,
  // Bedienung und Hinweise
  next: <path d="M9.4 5.8l6.2 6.2-6.2 6.2" />,
  tick: <path d="M5.4 12.6l4.3 4.2 9-9.4" />,
  back: <path d="M14.8 5.2L8 12l6.8 6.8" />,
  add: <path d="M12 5.4v13.200M5.400 12h13.200" />,
  barcode: <path d="M4 5.500v13M7.500 5.500v13M10.500 5.500v13M14 5.500v13M16.500 5.500v13M20 5.500v13" />,
  search: <path d="M10.6 4a6.6 6.6 0 1 0 0 13.200a6.600 6.600 0 0 0 0-13.200zM15.400 15.400l4.600 4.600" />,
  close: <path d="M6.6 6.6l10.8 10.8M17.4 6.6L6.6 17.4" />,
  flame: <path d="M12 3c.6 3.2 5.500 5.600 5.500 10.400a5.500 5.500 0 0 1-11 0c0-2 .9-3.400 2-4.600.3 1.500 1 2.300 1.800 2.600-.3-3 .3-6.200 1.700-8.400z" />,
  play: <path d="M8 5.2v13.6L18.8 12z" />,
  pause: <path d="M8.8 5.4v13.2M15.2 5.4v13.2" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11.2v5M12 7.7v.1" /></>,
  warning: <path d="M10.4 4.6L2.9 17.7a1.8 1.8 0 0 0 1.6 2.7h15a1.8 1.8 0 0 0 1.6-2.7L13.6 4.6a1.8 1.8 0 0 0-3.2 0zM12 9.6v4.2M12 17v.1" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  minus: <path d="M6 12h12" />,
  more: <path d="M12 6v12M6 12h12" />,
  equal: <path d="M5.6 9.4h12.8M5.6 14.6h12.8" />,
  offline: <path d="M3 3l18 18M8.6 16.2a5 5 0 0 1 6.8 0M5.2 12.6a9.8 9.8 0 0 1 4.6-2.5M14.6 10.2a9.8 9.8 0 0 1 4.2 2.4M2.4 9a14 14 0 0 1 4-2.5M10.8 5.2A14 14 0 0 1 21.6 9M12 19.6v.1" />,
};

export type IconName = keyof typeof icons;
export const iconNames = Object.keys(icons) as IconName[];

/** Schmuck neben einem Text. Steht ein Symbol allein, braucht der Knopf oder Link darum herum einen Namen. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="1.5em" height="1.5em" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[name]}
    </svg>
  );
}

/** Zwei Kreise mit gemeinsamer Mitte: ein Tracker für zwei. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 88 56" aria-hidden="true">
      <circle cx="28" cy="28" r="28" fill="#30b0c7" />
      <circle cx="60" cy="28" r="28" fill="#5856d6" />
      <path d="M44 5.02a28 28 0 0 1 0 45.96a28 28 0 0 1 0-45.96z" fill="#ffffff" />
    </svg>
  );
}
