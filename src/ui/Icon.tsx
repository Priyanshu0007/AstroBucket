const DRAWINGS = {
  logo: <><path d="M3.5 9 6 21h12l2.5-12" /><path d="M12 3v11M7.3 5.8l9.4 5.4M16.7 5.8l-9.4 5.4" /></>,
  star: <path d="M12 5v14M6 8.5l12 7M18 8.5l-12 7" />,
  find: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.500-4.500" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  down: <path d="m5 9 7 7 7-7" />,
  left: <path d="m15 5-7 7 7 7" />,
  right: <path d="m9 5 7 7-7 7" />,
  image: <><rect x="4" y="5" width="16" height="14" rx="2" /><path d="m5 17 5-5 4 4 2-2 3 3" /></>,
  video: <path d="M4 6h11v12H4zM15 11l5-3v8l-5-3" />,
  audio: <path d="M5 10v4M9 6v12M13 9v6M17 4v16M21 10v4" />,
  font: <path d="M6 19 12 5l6 14M8.500 14h7" />,
  code: <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />,
  document: <><path d="M6 4h8l4 4v12H6z" /><path d="M9.500 12h5M9.500 16h5" /></>,
  other: <><path d="M4 8.500 12 4l8 4.500v7L12 20l-8-4.500z" /><path d="m4 8.500 8 4.500 8-4.500M12 13v7" /></>,
  folder: <path d="M4 6h5l2 2h9v11H4z" />,
  pen: <path d="M5 19l1-4L16 5l3 3L9 18z" />,
  play: <path d="M8 5.500v13l11-6.500z" />,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  bin: <path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" />,
  download: <path d="M12 5v10M7.500 11l4.500 4.500 4.500-4.500M6 19h12" />,
  move: <path d="M5 12h13M13 7l5 5-5 5" />,
  undo: <><path d="M8 5 4 9l4 4" /><path d="M4 9h10a5 5 0 0 1 0 10h-4" /></>,
  rotate: <><path d="M5 5v5h5" /><path d="M5.500 10a7.500 7.500 0 1 1-1 4" /></>,
  flip: <path d="M12 4v16M9 7 4 17h5zM15 7l5 10h-5z" />,
  lock: <><rect x="6" y="11" width="12" height="8" rx="2" /><path d="M9 11V8a3 3 0 0 1 6 0v3" /></>,
  unlock: <><rect x="6" y="11" width="12" height="8" rx="2" /><path d="M9 11V8a3 3 0 0 1 5.600-1.500" /></>,
  crop: <path d="M7 3v14h14M3 7h14v14" />,
  check: <path d="m6 12.500 4 4 8-9" />,
  zip: <path d="M5 8h14v11H5zM4 5h16v3H4zM10 12h4" />,
  grid: <><rect x="5" y="5" width="5.500" height="5.500" rx="1.500" /><rect x="13.500" y="5" width="5.500" height="5.500" rx="1.500" /><rect x="5" y="13.500" width="5.500" height="5.500" rx="1.500" /><rect x="13.500" y="13.500" width="5.500" height="5.500" rx="1.500" /></>,
  list: <path d="M5 7h14M5 12h14M5 17h14" />,
  more: <path d="M6 12h.01M12 12h.01M18 12h.01" />,
  out: <path d="M13 5H5v14h8M11 12h9M16 8l4 4-4 4" />,
  zoomIn: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.500-4.500M11 8.500v5M8.500 11h5" /></>,
  zoomOut: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.500-4.500M8.500 11h5" /></>,
} as const;

export type IconName = keyof typeof DRAWINGS;

/** Decoration only. The button around it carries the words. */
export const Icon = ({ name, className = '' }: { name: IconName; className?: string }) => (
  <svg className={`icon ${className}`} viewBox="0 0 24 24" aria-hidden="true">
    {DRAWINGS[name]}
  </svg>
);
