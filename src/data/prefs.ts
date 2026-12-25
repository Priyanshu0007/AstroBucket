import { FORMATS } from './links';
import type { Format } from './links';
import { createStore, readSaved, save, useStore } from './store';
import type { SortKey } from './files';

export type Theme = 'auto' | 'light' | 'dark';

export interface Prefs {
  theme: Theme;
  format: Format;
  layout: 'grid' | 'list';
  sort: SortKey;
}

const KEY = 'astrobucket-prefs';
const saved = readSaved<Partial<Prefs>>(KEY) ?? {};
const prefs = createStore<Prefs>({
  theme: saved.theme ?? 'auto',
  format: FORMATS.find((format) => format === saved.format) ?? 'Link',
  layout: saved.layout === 'list' ? 'list' : 'grid',
  sort: saved.sort ?? 'name',
});

export const usePrefs = () => useStore(prefs);

/** The page also reads the theme before the app loads, so it never flashes the wrong one. */
export function setPrefs(change: Partial<Prefs>) {
  prefs.set((now) => ({ ...now, ...change }));
  save(KEY, prefs.get());
  const { theme } = prefs.get();
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
