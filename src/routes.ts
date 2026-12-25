import { useSyncExternalStore } from 'react';
import type { Bucket } from './data/links';
import { KINDS } from './data/kinds';
import type { Kind } from './data/kinds';

/**
 * Addresses live after the #, so they work on any host without setup, and the names of
 * people's repos and files are never sent to the server that hosts the app.
 */
export type Route =
  | { page: 'home' }
  | { page: 'sign-in' }
  | { page: 'buckets' }
  | { page: 'new' }
  | { page: 'history'; bucket: Bucket }
  | ({ page: 'bucket'; bucket: Bucket } & Place);

export interface Place {
  folder: string;
  kind: Kind | null;
  file: string | null;
  /** On a phone, "card" fills the screen with the file. */
  open: 'card' | 'preview' | 'edit' | null;
}

export const TOP: Place = { folder: '', kind: null, file: null, open: null };

const OPEN = ['card', 'preview', 'edit'] as const;
const pick = <T extends string>(options: readonly T[], value: string | null): T | null => options.find((option) => option === value) ?? null;
const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

export function parseRoute(hash: string): Route {
  const [address, query = ''] = hash.replace(/^#?\/?/, '').split('?');
  const [first = '', second = '', third = ''] = address.split('/').map(decode);
  if (!second) return first === 'buckets' || first === 'new' || first === 'sign-in' ? { page: first } : { page: 'home' };

  const at = second.indexOf('@');
  const bucket = { owner: first, repo: at === -1 ? second : second.slice(0, at), branch: at === -1 ? 'main' : second.slice(at + 1) };
  if (third === 'history') return { page: 'history', bucket };
  const params = new URLSearchParams(query);
  return {
    page: 'bucket',
    bucket,
    folder: params.get('in') ?? '',
    kind: pick(KINDS, params.get('kind')),
    file: params.get('file'),
    open: pick(OPEN, params.get('open')),
  };
}

export function hrefFor(route: Route): string {
  if (route.page === 'home') return '#/';
  if (route.page !== 'bucket' && route.page !== 'history') return `#/${route.page}`;
  const { owner, repo, branch } = route.bucket;
  const base = `#/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}@${encodeURIComponent(branch)}`;
  if (route.page === 'history') return `${base}/history`;
  const params = new URLSearchParams();
  if (route.folder) params.set('in', route.folder);
  if (route.kind) params.set('kind', route.kind);
  if (route.file) params.set('file', route.file);
  if (route.open) params.set('open', route.open);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
window.addEventListener('popstate', tell);
window.addEventListener('hashchange', tell);

/** Replacing keeps the back button useful: it goes to the last place, not the last file clicked. */
export function go(route: Route, { replace = false } = {}) {
  const href = hrefFor(route);
  if (href === window.location.hash) return;
  if (replace) window.history.replaceState(window.history.state, '', href);
  else window.history.pushState({ inApp: true }, '', href);
  tell();
}

const openedHere = () => Boolean((window.history.state as { inApp?: boolean } | null)?.inApp);

/** Goes back, or to `fallback` when the page was opened straight from an address. */
export function back(fallback: Route) {
  if (openedHere()) window.history.back();
  else go(fallback, { replace: true });
}

/** Closes something opened over a page, ending at `place`. The back button then does the same thing. */
export function close(place: Route) {
  if (!openedHere()) return go(place, { replace: true });
  window.addEventListener('popstate', () => go(place, { replace: true }), { once: true });
  window.history.back();
}

let cache: { hash: string; route: Route } | null = null;
const read = (): Route => {
  const { hash } = window.location;
  if (cache?.hash !== hash) cache = { hash, route: parseRoute(hash) };
  return cache!.route;
};

export const useRoute = (): Route =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, read);
