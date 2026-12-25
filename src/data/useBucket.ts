import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { fetchFolder, fetchRepo } from '../api/client';
import { commitChanges, readBucket } from '../api/commit';
import type { CommitResult, FileChange, Snapshot } from '../api/commit';
import { describeError } from '../api/errors';
import { commitMessage } from '../api/messages';
import type { GithubCredentials, GithubTreeItem } from '../api/types';
import { readDisk, writeDisk } from './disk';
import { applyChanges, foldersIn, reverseChanges, toFiles } from './files';
import type { BucketFile } from './files';
import { clearNotice, tell, tellProblem } from './notice';
import { planUndo } from './undo';

const listKey = ({ owner, repo, branch }: GithubCredentials) => ['bucket', owner, repo, branch] as const;
const diskKey = (creds: GithubCredentials) => listKey(creds).join('/');

/** Changes still on their way to GitHub. A list read now wouldn't include them yet. */
const unsaved = new Map<string, number>();

export interface BucketData {
  /** Everything Git holds, hidden placeholders included. */
  items: GithubTreeItem[];
  /** The commit this list came from. */
  commitSha: string | null;
  files: BucketFile[];
  folders: string[];
  size: number;
  truncated: boolean;
  loading: boolean;
  error: string | null;
}

/** The bucket's files, from one list. Shows the last list straight away, then refreshes quietly. */
export function useBucket(creds: GithubCredentials, folder: string): BucketData {
  const client = useQueryClient();
  const { data, error } = useQuery({
    queryKey: listKey(creds),
    queryFn: async () => {
      const key = listKey(creds);
      const known = client.getQueryData<Snapshot>(key) ?? (await readDisk<Snapshot>(diskKey(creds)));
      if (known && !client.getQueryData(key)) client.setQueryData(key, known);
      const next = await readBucket(creds, known);
      // A change made while this was loading is newer than what came back.
      const now = client.getQueryData<Snapshot>(key);
      if (unsaved.get(diskKey(creds)) && now) return now;
      void writeDisk(diskKey(creds), next);
      return next;
    },
    staleTime: 30_000,
    // The saved list still shows when there is no connection.
    networkMode: 'always',
    refetchOnWindowFocus: () => !unsaved.get(diskKey(creds)),
  });

  const truncated = data?.truncated ?? false;
  const folderList = useQuery({
    queryKey: ['folder', ...listKey(creds), data?.commitSha, folder],
    queryFn: () => fetchFolder(creds, folder),
    enabled: truncated,
    staleTime: Infinity,
  });

  const items = useMemo(() => {
    if (!data) return null;
    if (!folderList.data) return data.items;
    const known = new Set(data.items.map((item) => item.path));
    return [...data.items, ...folderList.data.filter((item) => !known.has(item.path))];
  }, [data, folderList.data]);

  return useMemo(() => {
    const files = items ? toFiles(items) : [];
    return {
      items: items ?? [],
      commitSha: data?.commitSha ?? null,
      files,
      folders: items ? foldersIn(items) : [],
      size: files.reduce((total, file) => total + file.size, 0),
      truncated,
      loading: !items && !error,
      error: error ? describeError(error) : null,
    };
  }, [items, data?.commitSha, error, truncated]);
}

export const useRepo = (creds: GithubCredentials) =>
  useQuery({ queryKey: ['repo', creds.owner, creds.repo], queryFn: () => fetchRepo(creds), staleTime: 10 * 60_000 }).data;

export interface Change {
  changes: FileChange[];
  message: string;
  /** Sizes of new contents, by content ID. */
  sizes?: Map<string, number>;
}

const patch = (client: QueryClient, creds: GithubCredentials, update: (now: Snapshot) => Snapshot) =>
  client.setQueryData<Snapshot>(listKey(creds), (now) => now && update(now));

/** Makes one commit. The list on screen changes at once, and changes back if GitHub refuses. */
async function saveChange(client: QueryClient, creds: GithubCredentials, { changes, message, sizes }: Change): Promise<CommitResult> {
  const key = diskKey(creds);
  unsaved.set(key, (unsaved.get(key) ?? 0) + 1);
  await client.cancelQueries({ queryKey: listKey(creds) });
  const before = client.getQueryData<Snapshot>(listKey(creds));
  patch(client, creds, (now) => ({ ...now, items: applyChanges(now.items, changes, sizes) }));

  let upToDate = false;
  try {
    const result = await commitChanges(creds, changes, message);
    patch(client, creds, (now) => {
      upToDate = !result.changed || now.commitSha === result.parentSha;
      return { ...now, commitSha: upToDate ? result.commitSha : null };
    });
    return result;
  } catch (error) {
    if (before) patch(client, creds, (now) => ({ ...now, commitSha: null, items: applyChanges(now.items, reverseChanges(before.items, changes)) }));
    throw error;
  } finally {
    unsaved.set(key, unsaved.get(key)! - 1);
    if (upToDate) void writeDisk(key, client.getQueryData(listKey(creds)));
    else if (!unsaved.get(key)) void client.invalidateQueries({ queryKey: listKey(creds) });
  }
}

export interface BucketActions {
  /** Makes one commit and offers Undo. Gives back null, and says why, if nothing was saved. */
  change: (change: Change, done: string) => Promise<CommitResult | null>;
  /** Adds commits made elsewhere, such as an upload, to the list on screen. */
  include: (result: CommitResult, changes: FileChange[], sizes: Map<string, number>) => void;
  undo: (commits: string[], what: string) => Promise<boolean>;
  refresh: () => void;
}

const list = (paths: string[]) => (paths.length === 1 ? paths[0] : `${paths[0]} and ${paths.length - 1} more`);

export function useBucketActions(creds: GithubCredentials): BucketActions {
  const client = useQueryClient();

  const undo = useCallback<BucketActions['undo']>(
    async (commits, what) => {
      const later = [...commits];
      let made = 0;
      const step = async (force: boolean): Promise<boolean> => {
        for (let sha = later.at(-1); sha; sha = later.at(-1)) {
          const now = await readBucket(creds);
          const plan = await planUndo(creds, sha, now.commitSha!);
          if (plan.clashes.length && !force) {
            tell({
              tone: 'ask',
              text: `${list(plan.clashes)} changed again after this. Undo anyway, and lose the newer version?`,
              actions: [
                { label: 'Undo anyway', run: () => void attempt(true) },
                { label: 'Keep it', run: () => clearNotice() },
              ],
            });
            return false;
          }
          if (plan.changes.length) {
            made += 1;
            await saveChange(client, creds, { changes: plan.changes, message: commitMessage('undo', `Undo: ${what}`), sizes: plan.sizes });
          }
          later.pop();
        }
        tell({ tone: 'done', text: made ? `Undone: ${what}` : 'That was already undone.' });
        return true;
      };
      const attempt = async (force: boolean) => {
        try {
          return await step(force);
        } catch (error) {
          tellProblem(`That wasn't undone. ${describeError(error)}`);
          return false;
        }
      };
      return attempt(false);
    },
    [client, creds],
  );

  const change = useCallback<BucketActions['change']>(
    async (next, done) => {
      if (!navigator.onLine) {
        tellProblem("You're offline. Changes are paused.");
        return null;
      }
      try {
        const result = await saveChange(client, creds, next);
        if (!result.changed) tell({ tone: 'done', text: 'Nothing needed to change.' });
        else tell({ tone: 'done', text: done, actions: [{ label: 'Undo', run: () => void undo([result.commitSha], done) }] });
        return result;
      } catch (error) {
        tellProblem(`Nothing was changed. ${describeError(error)}`);
        return null;
      }
    },
    [client, creds, undo],
  );

  const include = useCallback<BucketActions['include']>(
    (result, changes, sizes) => {
      const now = client.getQueryData<Snapshot>(listKey(creds));
      const upToDate = !now || !result.changed || now.commitSha === result.parentSha;
      patch(client, creds, (current) => ({ ...current, commitSha: upToDate ? result.commitSha : null, items: applyChanges(current.items, changes, sizes) }));
      if (upToDate) void writeDisk(diskKey(creds), client.getQueryData(listKey(creds)));
      else void client.invalidateQueries({ queryKey: listKey(creds) });
    },
    [client, creds],
  );

  const refresh = useCallback(() => void client.invalidateQueries({ queryKey: listKey(creds) }), [client, creds]);

  return useMemo(() => ({ change, include, undo, refresh }), [change, include, undo, refresh]);
}
