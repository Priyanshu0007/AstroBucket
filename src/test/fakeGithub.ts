import { HttpError } from '../api/http.ts';
import type { HttpRequest, HttpResponse, Transport } from '../api/http.ts';

/**
 * An in-memory GitHub for tests. It follows GitHub's documented behaviour for the
 * endpoints AstroBucket writes through, including the ways they refuse a request.
 */

interface Entry {
  sha: string;
  mode: string;
}
type Tree = Map<string, Entry>;
interface Commit {
  sha: string;
  tree: string;
  parents: string[];
  message: string;
  date: string;
}
interface Failure {
  match: RegExp;
  status?: number;
  message?: string;
  headers?: Record<string, string>;
  /** Drop the connection instead of answering: before the change is applied, or after. */
  drop?: 'before' | 'after';
}
interface TreeInput {
  path: string;
  mode: string;
  type: string;
  sha: string | null;
}

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

class Refusal extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function createFakeGithub(initial: Record<string, string> | null = {}) {
  const ids = new Map<string, string>();
  const blobs = new Map<string, string>();
  const trees = new Map<string, Tree>([[EMPTY_TREE, new Map()]]);
  const commits = new Map<string, Commit>();
  const log: Commit[] = [];
  const requests: string[] = [];
  const failures: Failure[] = [];
  let beforeBranchMoves: (() => void) | null = null;
  let head: string | null = null;
  let activeBlobs = 0;
  let mostBlobsAtOnce = 0;

  const idFor = (key: string) => {
    if (!ids.has(key)) ids.set(key, (ids.size + 1).toString(16).padStart(40, '0'));
    return ids.get(key)!;
  };
  const storeBlob = (content: string) => {
    const sha = idFor(`blob:${content}`);
    blobs.set(sha, content);
    return sha;
  };
  const storeTree = (tree: Tree) => {
    if (tree.size === 0) return EMPTY_TREE;
    const sorted = [...tree.entries()].sort(([a], [b]) => a.localeCompare(b));
    const sha = idFor(`tree:${JSON.stringify(sorted)}`);
    trees.set(sha, new Map(sorted));
    return sha;
  };
  const storeCommit = (tree: string, parents: string[], message: string) => {
    const sha = idFor(`commit:${tree}:${parents}:${message}:${commits.size}`);
    const commit = { sha, tree, parents, message, date: new Date().toISOString() };
    commits.set(sha, commit);
    return commit;
  };
  const moveBranch = (commit: Commit) => {
    head = commit.sha;
    log.push(commit);
  };
  const headTree = (): Tree => (head ? trees.get(commits.get(head)!.tree)! : new Map());

  const commitFromElsewhere = (changes: Record<string, string | null>, message = 'Changed elsewhere') => {
    const next = new Map(headTree());
    for (const [path, content] of Object.entries(changes)) {
      if (content === null) next.delete(path);
      else next.set(path, { sha: storeBlob(content), mode: '100644' });
    }
    moveBranch(storeCommit(storeTree(next), head ? [head] : [], message));
  };

  if (initial) commitFromElsewhere(initial, 'Initial commit');
  log.length = 0;

  const requireHistory = () => {
    if (!head) throw new Refusal(409, 'Git Repository is empty.');
  };

  /** Newest first, following the first parent. */
  const history = (from: string | null) => {
    const all: Commit[] = [];
    for (let sha = from; sha; sha = commits.get(sha)!.parents[0] ?? null) all.push(commits.get(sha)!);
    return all;
  };
  const entryAt = (commit: Commit | undefined, path: string) => commit && trees.get(commit.tree)!.get(path);

  const answer = (method: string, path: string, body: Record<string, unknown>, query: HttpRequest['params'] = {}): { status: number; data: unknown } => {
    const params = Object.fromEntries(Object.entries(query).map(([name, value]) => [name, value === undefined ? '' : String(value)]));
    if (method === 'GET' && path === 'commits') {
      requireHistory();
      const page = Number(params.page || 1);
      const size = Number(params.per_page || 30);
      const touched = history(head).filter(
        (commit) => !params.path || entryAt(commit, params.path)?.sha !== entryAt(commits.get(commit.parents[0]), params.path)?.sha,
      );
      return {
        status: 200,
        data: touched.slice((page - 1) * size, page * size).map(({ sha, message, parents, date }) => ({
          sha, html_url: `https://github.com/me/bucket/commit/${sha}`, commit: { message, committer: { date } }, parents: parents.map((parent) => ({ sha: parent })),
        })),
      };
    }
    if (method === 'GET' && path.startsWith('commits/')) {
      const commit = commits.get(path.slice('commits/'.length));
      if (!commit) throw new Refusal(404, 'Not Found');
      const before = trees.get(commits.get(commit.parents[0])?.tree ?? EMPTY_TREE)!;
      const after = trees.get(commit.tree)!;
      const changed = [...after].filter(([file, entry]) => before.get(file)?.sha !== entry.sha);
      return { status: 200, data: { files: changed.map(([filename, entry]) => ({ filename, sha: entry.sha, status: before.has(filename) ? 'modified' : 'added' })) } };
    }
    if (method === 'GET' && path.startsWith('git/blobs/')) {
      const content = blobs.get(path.slice('git/blobs/'.length));
      if (content === undefined) throw new Refusal(404, 'Not Found');
      return { status: 200, data: content };
    }
    if (method === 'GET' && path.startsWith('contents/')) {
      const wanted = path.slice('contents/'.length);
      const entry = entryAt(commits.get(params.ref) ?? commits.get(head ?? ''), wanted);
      if (!entry) throw new Refusal(404, 'Not Found');
      return { status: 200, data: { path: wanted, name: wanted.split('/').pop(), sha: entry.sha, size: blobs.get(entry.sha)!.length, type: 'file' } };
    }
    if (method === 'GET' && path.startsWith('git/ref/heads/')) {
      requireHistory();
      if (path !== 'git/ref/heads/main') throw new Refusal(404, 'Not Found');
      return { status: 200, data: { object: { sha: head } } };
    }
    if (method === 'GET' && path.startsWith('git/commits/')) {
      const commit = commits.get(path.slice('git/commits/'.length));
      if (!commit) throw new Refusal(404, 'Not Found');
      return { status: 200, data: { sha: commit.sha, message: commit.message, tree: { sha: commit.tree }, parents: commit.parents.map((sha) => ({ sha })) } };
    }
    if (method === 'GET' && path.startsWith('git/trees/')) {
      const wanted = path.slice('git/trees/'.length);
      const tree = wanted === 'main' ? headTree() : trees.get(wanted);
      if (!tree || tree.size === 0) throw new Refusal(404, 'Not Found');
      const folders = new Set<string>();
      for (const file of tree.keys()) {
        const parts = file.split('/');
        for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join('/'));
      }
      return {
        status: 200,
        data: {
          truncated: false,
          tree: [
            ...[...folders].map((folder) => ({ path: folder, type: 'tree', mode: '040000', sha: idFor(`folder:${folder}`) })),
            ...[...tree].map(([file, entry]) => ({
              path: file,
              type: 'blob',
              mode: entry.mode,
              sha: entry.sha,
              size: blobs.get(entry.sha)!.length,
            })),
          ],
        },
      };
    }
    if (method === 'POST' && path === 'git/blobs') {
      requireHistory();
      return { status: 201, data: { sha: storeBlob(atob(body.content as string)) } };
    }
    if (method === 'POST' && path === 'git/trees') {
      const next: Tree = new Map(body.base_tree ? trees.get(body.base_tree as string)! : []);
      for (const item of body.tree as TreeInput[]) {
        if (item.path.split('/').some((part) => ['', '.', '..', '.git'].includes(part.toLowerCase()))) {
          throw new Refusal(422, 'tree.path contains a malformed path component');
        }
        if (item.sha === null) {
          if (!next.delete(item.path)) throw new Refusal(422, 'GitRPC::BadObjectState');
          continue;
        }
        if (!blobs.has(item.sha)) throw new Refusal(422, `tree.sha ${item.sha} is not a valid blob`);
        // Like Git, a file at "a" and a file at "a/b" can't both exist. The newer one wins, silently.
        for (const file of [...next.keys()]) {
          if (item.path.startsWith(`${file}/`) || file.startsWith(`${item.path}/`)) next.delete(file);
        }
        next.set(item.path, { sha: item.sha, mode: item.mode });
      }
      return { status: 201, data: { sha: storeTree(next) } };
    }
    if (method === 'POST' && path === 'git/commits') {
      const commit = storeCommit(body.tree as string, body.parents as string[], body.message as string);
      return { status: 201, data: { sha: commit.sha } };
    }
    if (method === 'PATCH' && path === 'git/refs/heads/main') {
      beforeBranchMoves?.();
      const commit = commits.get(body.sha as string);
      if (!commit) throw new Refusal(422, 'Object does not exist');
      if (body.force || commit.parents[0] !== head) throw new Refusal(422, 'Update is not a fast forward');
      moveBranch(commit);
      return { status: 200, data: { object: { sha: head } } };
    }
    if (method === 'PUT' && path.startsWith('contents/')) {
      commitFromElsewhere({ [path.slice('contents/'.length)]: atob(body.content as string) }, body.message as string);
      return { status: 201, data: {} };
    }
    throw new Error(`The fake GitHub has no answer for ${method} ${path}`);
  };

  const respond = (status: number, data: unknown, headers: Record<string, string> = {}): HttpResponse => {
    const response = { data, status, headers };
    if (status < 400) return response;
    throw new HttpError(`Request failed with status code ${status}`, response);
  };

  const transport: Transport = async ({ method, url, body, params, onSent }) => {
    const path = decodeURIComponent(url.replace(/^.*?\/repos\/[^/]+\/[^/]+\//, ''));
    const name = `${method} ${path}`;
    requests.push(name);

    const isBlob = name === 'POST git/blobs';
    if (isBlob) {
      activeBlobs++;
      mostBlobsAtOnce = Math.max(mostBlobsAtOnce, activeBlobs);
      onSent?.(0.5);
      await new Promise((resolve) => setTimeout(resolve, 2));
      activeBlobs--;
    }

    const index = failures.findIndex((failure) => failure.match.test(name));
    const failure = index === -1 ? null : failures.splice(index, 1)[0];
    if (failure?.drop === 'before') throw new HttpError('Network Error');
    if (failure?.status) return respond(failure.status, { message: failure.message ?? '' }, failure.headers);

    let result: { status: number; data: unknown };
    try {
      result = answer(method, path, (body ?? {}) as Record<string, unknown>, params);
    } catch (error) {
      if (error instanceof Refusal) return respond(error.status, { message: error.message });
      throw error;
    }
    if (failure?.drop === 'after') throw new HttpError('Network Error');
    return respond(result.status, result.data);
  };

  return {
    transport,
    /** Every commit since the fake was created, oldest first. */
    commits: log,
    requests,
    commitFromElsewhere,
    files: () => Object.fromEntries([...headTree()].map(([path, entry]) => [path, blobs.get(entry.sha)!])),
    mode: (path: string) => headTree().get(path)?.mode,
    setMode: (path: string, mode: string) => {
      const next = new Map(headTree());
      next.set(path, { ...next.get(path)!, mode });
      moveBranch(storeCommit(storeTree(next), [head!], 'Change mode'));
      log.length = 0;
    },
    shaOf: (path: string) => headTree().get(path)!.sha,
    failNext: (failure: Failure) => failures.push(failure),
    beforeBranchMoves: (run: (() => void) | null) => {
      beforeBranchMoves = run;
    },
    mostBlobsAtOnce: () => mostBlobsAtOnce,
  };
}

export type FakeGithub = ReturnType<typeof createFakeGithub>;
