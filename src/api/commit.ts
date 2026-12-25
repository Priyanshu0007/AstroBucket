import { HttpError, messageIn } from './http';
import { apiClient } from './client';
import type { Options } from './client';
import type { HttpRequest } from './http';
import { withRetry } from './request';
import type { RetryOptions } from './request';
import type { GithubCredentials, GithubTreeItem } from './types';

const TRIES = 3;
/** Git's fixed id for a folder with nothing in it. GitHub can't be asked for it. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const NORMAL_FILE = '100644';
const EXECUTABLE_FILE = '100755';

export interface FileChange {
  path: string;
  /** The stored contents to put at this path. Null removes the file. */
  blobSha: string | null;
  mode?: string;
  /** What must be at this path now. Null means nothing. Left out means anything. */
  expected?: string | null;
}

export interface CommitResult {
  commitSha: string;
  parentSha: string;
  /** False when the bucket already looked like this, so no commit was needed. */
  changed: boolean;
}

export class ConflictError extends Error {
  readonly paths: string[];
  constructor(paths: string[], reason: 'taken' | 'changed') {
    const [first] = paths;
    const one = paths.length === 1;
    super(
      reason === 'taken'
        ? one
          ? `${first} already exists.`
          : `${paths.length} files already exist, including ${first}.`
        : one
          ? `${first} was changed somewhere else. The newest version is here now, so check it and try again.`
          : `${paths.length} files were changed somewhere else, including ${first}. The newest versions are here now, so check them and try again.`,
    );
    this.name = 'ConflictError';
    this.paths = paths;
  }
}

export class BusyError extends Error {
  constructor() {
    super('This bucket keeps changing. Try again in a moment.');
    this.name = 'BusyError';
  }
}

const request = <T>(creds: GithubCredentials, method: HttpRequest['method'], path: string, options: Options = {}) =>
  apiClient
    .request<T>(method, `/repos/${creds.owner}/${creds.repo}/${path}`, { headers: creds.token ? { Authorization: `Bearer ${creds.token}` } : {}, ...options })
    .then((response) => response.data);

const branchPath = (branch: string) => branch.split('/').map(encodeURIComponent).join('/');

export const readBranch = (creds: GithubCredentials) =>
  withRetry(() =>
    request<{ object: { sha: string } }>(creds, 'GET', `git/ref/heads/${branchPath(creds.branch)}`, {
      // Browsers keep GitHub's answers for a minute, and this one has to be current.
      params: { _: Date.now() },
    }),
  ).then((ref) => ref.object.sha);

export const readTree = async (creds: GithubCredentials, sha: string) => {
  if (sha === EMPTY_TREE) return { items: new Map<string, GithubTreeItem>(), truncated: false };
  const tree = await withRetry(() =>
    request<{ tree: GithubTreeItem[]; truncated: boolean }>(creds, 'GET', `git/trees/${sha}`, { params: { recursive: '1' } }),
  );
  return { items: new Map(tree.tree.map((item) => [item.path, item])), truncated: tree.truncated };
};

/** One commit's files, message and parents. */
export const readCommit = (creds: GithubCredentials, sha: string) =>
  withRetry(() => request<{ tree: { sha: string }; parents: { sha: string }[]; message: string }>(creds, 'GET', `git/commits/${sha}`));

export interface Snapshot {
  /** Null for a repo with no commits yet, or when the list is known to be out of date. */
  commitSha: string | null;
  items: GithubTreeItem[];
  /** GitHub stopped listing partway, because the bucket is so large. */
  truncated: boolean;
}

/** Every file in the bucket now. Costs one request when nothing has changed since `known`. */
export async function readBucket(creds: GithubCredentials, known?: Snapshot): Promise<Snapshot> {
  let commitSha: string;
  try {
    commitSha = await readBranch(creds);
  } catch (error) {
    if (error instanceof HttpError && error.response?.status === 409) return { commitSha: null, items: [], truncated: false };
    throw error;
  }
  if (known && known.commitSha === commitSha) return known;
  const { items, truncated } = await readTree(creds, (await readCommit(creds, commitSha)).tree.sha);
  return { commitSha, items: [...items.values()].filter((item) => item.type === 'blob' || truncated), truncated };
}

/** Stores a file's contents. Nothing in the bucket changes until a commit uses them. */
export function createBlob(
  creds: GithubCredentials,
  contentBase64: string,
  { onProgress, onWait }: RetryOptions & { onProgress?: (fraction: number) => void } = {},
): Promise<string> {
  return withRetry(
    () =>
      request<{ sha: string }>(creds, 'POST', 'git/blobs', {
        body: { content: contentBase64, encoding: 'base64' },
        onSent: onProgress,
      }),
    { onWait },
  ).then((blob) => blob.sha);
}

/** GitHub can't store contents in a repo that has no commits yet, so this makes the first one. */
export async function ensureBranch(creds: GithubCredentials): Promise<void> {
  try {
    await readBranch(creds);
  } catch (error) {
    if (!(error instanceof HttpError) || error.response?.status !== 409) throw error;
    await request(creds, 'PUT', 'contents/.gitkeep', {
      body: { message: 'Start the bucket', content: '', branch: creds.branch },
    });
  }
}

const fileInTheWay = (path: string, items: Map<string, GithubTreeItem>): boolean => {
  if (items.get(path)?.type === 'tree') return true;
  const parts = path.split('/');
  return parts.some((_, i) => i > 0 && items.get(parts.slice(0, i).join('/'))?.type === 'blob');
};

interface TreeEntry {
  path: string;
  mode: string;
  type: 'blob';
  sha: string | null;
}

/**
 * Compares the wanted changes with what is in the bucket now. GitHub overwrites without
 * asking when it builds a tree, so anything that shouldn't be replaced is caught here.
 */
async function planTree(creds: GithubCredentials, treeSha: string, changes: FileChange[]): Promise<TreeEntry[]> {
  const { items, truncated } = await readTree(creds, treeSha);
  const taken: string[] = [];
  const changed: string[] = [];
  const entries: TreeEntry[] = [];

  for (const { path, blobSha, mode, expected } of changes) {
    const now = items.get(path);
    const unknown = !now && truncated;

    if (blobSha === null) {
      if (!now && !unknown) continue;
      if (now && typeof expected === 'string' && now.sha !== expected) changed.push(path);
      entries.push({ path, mode: now?.mode ?? NORMAL_FILE, type: 'blob', sha: null });
      continue;
    }

    if (fileInTheWay(path, items) || (expected === null && now)) taken.push(path);
    else if (typeof expected === 'string' && !unknown && now?.sha !== expected) changed.push(path);

    const finalMode = mode ?? (now?.mode === EXECUTABLE_FILE ? EXECUTABLE_FILE : NORMAL_FILE);
    if (now?.sha === blobSha && now.mode === finalMode) continue;
    entries.push({ path, mode: finalMode, type: 'blob', sha: blobSha });
  }

  if (taken.length) throw new ConflictError(taken, 'taken');
  if (changed.length) throw new ConflictError(changed, 'changed');
  return entries;
}

const isStale = (error: unknown) =>
  error instanceof HttpError && /fast.?forward/i.test(messageIn(error));

async function commitOnce(creds: GithubCredentials, changes: FileChange[], message: string): Promise<CommitResult> {
  for (let attempt = 1; ; attempt++) {
    const parentSha = await readBranch(creds);
    const parent = await readCommit(creds, parentSha);
    const entries = await planTree(creds, parent.tree.sha, changes);
    if (!entries.length) return { commitSha: parentSha, parentSha, changed: false };

    const base = parent.tree.sha === EMPTY_TREE ? {} : { base_tree: parent.tree.sha };
    const tree = await withRetry(() => request<{ sha: string }>(creds, 'POST', 'git/trees', { body: { ...base, tree: entries } }));
    const commit = await withRetry(() =>
      request<{ sha: string }>(creds, 'POST', 'git/commits', { body: { message, tree: tree.sha, parents: [parentSha] } }),
    );
    const result = { commitSha: commit.sha, parentSha, changed: true };

    try {
      await withRetry(() =>
        request(creds, 'PATCH', `git/refs/heads/${branchPath(creds.branch)}`, { body: { sha: commit.sha, force: false } }),
      );
      return result;
    } catch (error) {
      // The reply may have been lost after the branch moved, so ask instead of assuming.
      const now = await readBranch(creds);
      if (now === commit.sha) return result;
      if (now === parentSha && !isStale(error)) throw error;
      if (attempt === TRIES) throw new BusyError();
    }
  }
}

const queues = new Map<string, Promise<unknown>>();

/**
 * Makes one commit from any number of changes. Changes to the same bucket run one at a
 * time. If someone else commits first, this rebuilds on their version and tries again.
 */
export function commitChanges(creds: GithubCredentials, changes: FileChange[], message: string): Promise<CommitResult> {
  const key = `${creds.owner}/${creds.repo}@${creds.branch}`.toLowerCase();
  const lastPerPath = [...new Map(changes.map((change) => [change.path, change])).values()];
  const run = () => commitOnce(creds, lastPerPath, message);
  const result = (queues.get(key) ?? Promise.resolve()).then(run, run);
  queues.set(key, result);
  return result;
}
