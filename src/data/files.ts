import type { FileChange } from '../api/commit';
import type { GithubTreeItem } from '../api/types';
import { KINDS, extensionOf, kindOf } from './kinds';
import type { Kind } from './kinds';

/** Git can't store an empty folder, so this name keeps one. It is never shown. */
export const KEEP = '.gitkeep';

export interface BucketFile {
  path: string;
  name: string;
  /** Empty for the top of the bucket. */
  folder: string;
  sha: string;
  size: number;
  mode?: string;
  kind: Kind;
}

export const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function toFiles(items: GithubTreeItem[]): BucketFile[] {
  return items
    .filter((item) => item.type === 'blob' && nameOf(item.path) !== KEEP)
    .map((item) => ({
      path: item.path,
      name: nameOf(item.path),
      folder: folderOf(item.path),
      sha: item.sha,
      size: item.size ?? 0,
      mode: item.mode,
      kind: kindOf(item.path),
    }))
    .sort((a, b) => names.compare(a.name, b.name) || names.compare(a.path, b.path));
}

/** Every folder, including empty ones and folders that only hold other folders. */
export function foldersIn(items: GithubTreeItem[]): string[] {
  const folders = new Set<string>();
  for (const { path, type } of items) {
    if (type === 'tree') folders.add(path);
    for (let folder = folderOf(path); folder && !folders.has(folder); folder = folderOf(folder)) folders.add(folder);
  }
  return [...folders].sort(names.compare);
}

export const subfoldersOf = (folders: string[], parent: string) => folders.filter((folder) => folderOf(folder) === parent);

export interface View {
  folder: string;
  kind: Kind | null;
  search: string;
}

/** The top of the bucket shows every file in every folder. Opening a folder shows what is in it. */
export function filesInView(files: BucketFile[], { folder, kind, search }: View): BucketFile[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return files.filter(
    (file) =>
      (!kind || file.kind === kind) &&
      (!folder || (words.length ? `${file.folder}/`.startsWith(`${folder}/`) : file.folder === folder)) &&
      words.every((word) => file.path.toLowerCase().includes(word)),
  );
}

export type SortKey = 'name' | 'size' | 'kind';

export function sortFiles(files: BucketFile[], key: SortKey): BucketFile[] {
  if (key === 'name') return files;
  if (key === 'size') return [...files].sort((a, b) => b.size - a.size);
  return [...files].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

export interface KindTotal {
  kind: Kind;
  count: number;
  size: number;
}

export function kindTotals(files: BucketFile[]): KindTotal[] {
  const totals = new Map<Kind, KindTotal>();
  for (const { kind, size } of files) {
    const total = totals.get(kind) ?? { kind, count: 0, size: 0 };
    total.count += 1;
    total.size += size;
    totals.set(kind, total);
  }
  return KINDS.flatMap((kind) => totals.get(kind) ?? []);
}

/** What the list will look like after these changes, so the screen doesn't wait for GitHub. */
export function applyChanges(items: GithubTreeItem[], changes: FileChange[], sizes: Map<string, number> = new Map()): GithubTreeItem[] {
  const next = new Map(items.map((item) => [item.path, item]));
  const sizeOf = new Map(items.map((item) => [item.sha, item.size]));
  for (const { path, blobSha, mode } of changes) {
    if (blobSha === null) next.delete(path);
    else next.set(path, { path, sha: blobSha, type: 'blob', mode: mode ?? next.get(path)?.mode, size: sizes.get(blobSha) ?? sizeOf.get(blobSha) });
  }
  return [...next.values()];
}

/** The changes that take the list from `after` back to `before`, for the paths that were touched. */
export function reverseChanges(before: GithubTreeItem[], changes: FileChange[]): FileChange[] {
  const had = new Map(before.map((item) => [item.path, item]));
  return changes.map(({ path }) => ({ path, blobSha: had.get(path)?.sha ?? null, mode: had.get(path)?.mode }));
}

/** "logo.png" gives "logo-2.png" when that name is taken, and so on. */
export function freeName(path: string, taken: (path: string) => boolean): string {
  if (!taken(path)) return path;
  const extension = extensionOf(path);
  const end = extension && nameOf(path).lastIndexOf('.') > 0 ? path.length - extension.length - 1 : path.length;
  for (let n = 2; ; n++) {
    const next = `${path.slice(0, end)}-${n}${path.slice(end)}`;
    if (!taken(next)) return next;
  }
}

/** Why a name can't be used, or null if it can. */
export function nameProblem(name: string): string | null {
  const clean = name.trim();
  if (!clean) return 'Give it a name.';
  if (clean.includes('/')) return "A name can't contain a slash.";
  if (clean === '.' || clean === '..' || clean.toLowerCase() === '.git') return "Git doesn't allow this name.";
  return null;
}
