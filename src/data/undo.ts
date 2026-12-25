import { readCommit, readTree } from '../api/commit';
import type { FileChange } from '../api/commit';
import type { GithubCredentials, GithubTreeItem } from '../api/types';

type Tree = Map<string, GithubTreeItem>;

const same = (a?: GithubTreeItem, b?: GithubTreeItem) => a?.sha === b?.sha && a?.mode === b?.mode;

export interface UndoPlan {
  changes: FileChange[];
  /** Files that have changed again since, so putting them back would lose something. */
  clashes: string[];
  /** Sizes of what is put back, by content ID, for the list on screen. */
  sizes: Map<string, number>;
}

/** Puts back only the files one commit touched, and leaves everything else alone. */
export function undoChanges(before: Tree, after: Tree, now: Tree): UndoPlan {
  const plan: UndoPlan = { changes: [], clashes: [], sizes: new Map() };
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    const was = before.get(path);
    const became = after.get(path);
    if (was?.type === 'tree' || became?.type === 'tree' || same(was, became)) continue;
    const current = now.get(path);
    if (same(current, was)) continue;
    if (!same(current, became)) plan.clashes.push(path);
    if (was?.size !== undefined) plan.sizes.set(was.sha, was.size);
    plan.changes.push({ path, blobSha: was?.sha ?? null, mode: was?.mode, expected: current?.sha ?? null });
  }
  return plan;
}

/** Works out how to undo a commit, by comparing it with the one before it and with the bucket now. */
export async function planUndo(creds: GithubCredentials, commitSha: string, nowSha: string): Promise<UndoPlan> {
  const commit = await readCommit(creds, commitSha);
  const treeOf = async (sha: string) => readTree(creds, (await readCommit(creds, sha)).tree.sha);
  const nothing = { items: new Map<string, GithubTreeItem>(), truncated: false };
  const [before, after, now] = await Promise.all([
    commit.parents[0] ? treeOf(commit.parents[0].sha) : nothing,
    readTree(creds, commit.tree.sha),
    treeOf(nowSha),
  ]);
  if (before.truncated || after.truncated || now.truncated) throw new Error('This bucket is too large to undo from here. You can revert the commit on GitHub.');
  return undoChanges(before.items, after.items, now.items);
}
