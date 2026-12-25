import type { FileChange } from './commit';
import type { GithubTreeItem } from './types';

export interface BucketItem {
  path: string;
  sha: string;
  type: 'file' | 'dir';
}

const filesIn = (tree: GithubTreeItem[], folder: string) =>
  tree.filter((entry) => entry.type === 'blob' && entry.path.startsWith(`${folder}/`));

/** Everything to remove to delete these files and folders. */
export function removeChanges(tree: GithubTreeItem[], items: BucketItem[]): FileChange[] {
  const changes = new Map<string, FileChange>();
  for (const item of items) {
    for (const { path, sha } of item.type === 'dir' ? filesIn(tree, item.path) : [item]) {
      changes.set(path, { path, blobSha: null, expected: sha });
    }
  }
  return [...changes.values()];
}

/** Moves or renames a file or folder. The contents are already stored, so nothing is uploaded. */
export function moveChanges(tree: GithubTreeItem[], from: BucketItem, to: string, overwrite = false): FileChange[] {
  if (from.type === 'dir' && `${to}/`.startsWith(`${from.path}/`)) throw new Error("A folder can't be moved into itself.");

  const files = from.type === 'dir' ? filesIn(tree, from.path) : [tree.find((entry) => entry.path === from.path) ?? from];
  return files.flatMap((file) => [
    {
      path: to + file.path.slice(from.path.length),
      blobSha: file.sha,
      ...('mode' in file && file.mode ? { mode: file.mode } : {}),
      ...(overwrite ? {} : { expected: null }),
    },
    { path: file.path, blobSha: null, expected: file.sha },
  ]);
}
