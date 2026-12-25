export const KINDS = ['image', 'video', 'audio', 'font', 'code', 'document', 'other'] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_NAMES: Record<Kind, string> = {
  image: 'Images',
  video: 'Video',
  audio: 'Audio',
  font: 'Fonts',
  code: 'Code',
  document: 'Documents',
  other: 'Other',
};

const EXTENSIONS: Record<Exclude<Kind, 'other'>, string> = {
  image: 'png jpg jpeg gif svg webp ico bmp avif',
  video: 'mp4 webm mov m4v ogv',
  audio: 'mp3 wav ogg oga m4a aac flac opus',
  font: 'woff2 woff ttf otf eot',
  code: 'js mjs cjs jsx ts tsx json html htm css scss less py java c cpp h go rs php rb sh yml yaml xml sql ini toml env map vue svelte lua swift kt cs wasm gitignore',
  document: 'md markdown txt pdf docx doc xlsx xls csv tsv pptx ppt odt ods rtf log',
};

const KIND_BY_EXTENSION = new Map(
  Object.entries(EXTENSIONS).flatMap(([kind, list]) => list.split(' ').map((extension) => [extension, kind as Kind] as const)),
);

/** "logo.min.JS" gives "js". A name with no dot gives "". */
export const extensionOf = (path: string): string => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
};

export const kindOf = (path: string): Kind => KIND_BY_EXTENSION.get(extensionOf(path)) ?? 'other';

export type Reader = 'image' | 'video' | 'audio' | 'pdf' | 'markdown' | 'text' | 'spreadsheet' | 'word' | 'font' | 'none';

const READERS: Record<string, Reader> = {
  pdf: 'pdf', md: 'markdown', markdown: 'markdown', docx: 'word',
  xlsx: 'spreadsheet', xls: 'spreadsheet', ods: 'spreadsheet', csv: 'spreadsheet', tsv: 'spreadsheet',
  txt: 'text', log: 'text', wasm: 'none', eot: 'none',
};

/** What can show this file in the full preview. */
export const readerFor = (path: string): Reader => {
  const known = READERS[extensionOf(path)];
  if (known) return known;
  const kind = kindOf(path);
  if (kind === 'code') return 'text';
  return kind === 'document' || kind === 'other' ? 'none' : kind;
};

const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', ico: 'image/x-icon', bmp: 'image/bmp', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac',
  pdf: 'application/pdf',
};

/** GitHub sends every file without a type, and browsers need one to show media. */
export const mediaType = (path: string): string => TYPES[extensionOf(path)] ?? 'application/octet-stream';

/** An SVG is drawn from shapes, and the editor would flatten it to pixels. */
export const canEdit = (path: string): boolean => ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif', 'gif', 'ico'].includes(extensionOf(path));
