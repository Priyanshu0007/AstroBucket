import { useCallback, useEffect, useRef, useState } from 'react';
import type { FileChange } from '../api/commit';
import { clockTime } from '../api/errors';
import type { GithubCredentials } from '../api/types';
import { uploadBatch } from '../api/upload';
import type { BucketFile } from '../data/files';
import { count } from '../data/format';
import { cdnUrl } from '../data/links';
import { waitForLink } from '../data/live';
import type { LinkState } from '../data/live';
import { keepThumb, thumbFromFile } from '../data/thumbnails';
import type { BucketActions } from '../data/useBucket';
import type { Picked } from './picked';
import { answerItem, planItems, swapFile } from './plan';
import type { Answer, Item } from './plan';
import { shrinkImage } from './shrink';

export interface Uploads {
  items: Item[];
  folder: string;
  /** What jsDelivr says about each saved file. Missing while it is being asked. */
  links: Record<string, LinkState>;
  notice: string | null;
  busy: boolean;
  commits: string[];
  add: (picked: Picked[], folder: string) => void;
  answer: (ids: string[], answer: Answer) => void;
  makeSmaller: (id: string) => void;
  leaveOut: (ids: string[]) => void;
  tryAgain: (ids: string[]) => void;
  undo: () => void;
  dismiss: () => void;
}

interface Options {
  creds: GithubCredentials;
  files: BucketFile[];
  isPrivate: boolean;
  actions: BucketActions;
  onSaved: (paths: string[]) => void;
}

const inUse = (item: Item) => item.status !== 'saved' && item.status !== 'failed' && !item.question;

export function useUploads({ creds, files, isPrivate, actions, onSaved }: Options): Uploads {
  const [items, setItems] = useState<Item[]>([]);
  const [folder, setFolder] = useState('');
  const [links, setLinks] = useState<Record<string, LinkState>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [commits, setCommits] = useState<string[]>([]);
  const checks = useRef(new AbortController());
  useEffect(() => () => checks.current.abort(), []);

  const update = useCallback(
    (id: string, change: Partial<Item>) => setItems((now) => now.map((item) => (item.id === id ? { ...item, ...change } : item))),
    [],
  );

  const check = useCallback(
    async (item: Item, commitSha: string) => {
      // A replaced file's usual link already answers, with the old file. The permanent link tells the truth.
      const url = cdnUrl(creds, item.path, item.replaces ? commitSha : undefined);
      const { signal } = checks.current;
      const state = await waitForLink(url, signal);
      if (!signal.aborted) setLinks((now) => ({ ...now, [item.id]: state }));
    },
    [creds],
  );

  const send = useCallback(
    async (batch: Item[], into: string) => {
      if (!batch.length) return;
      const shas = new Map<string, string>();
      const { commit } = await uploadBatch(
        creds,
        batch.map(({ id, path, file, replaces }) => ({ id, path, file, expected: replaces })),
        {
          folder: into,
          onWait: (until) => setNotice(`GitHub asked us to slow down. Carrying on at ${clockTime(until)}.`),
          onUpdate: (id, next) => {
            setNotice(null);
            if (next.status === 'completed') {
              shas.set(id, next.sha);
              update(id, { status: 'saved', progress: 100, sha: next.sha });
            } else if (next.status === 'failed') update(id, { status: 'failed', error: next.error });
            else update(id, { status: 'uploading', progress: next.progress });
          },
        },
      );
      setNotice(null);
      if (!commit) return actions.refresh();

      const saved = batch.filter(({ id }) => shas.has(id));
      const changes: FileChange[] = saved.map(({ id, path }) => ({ path, blobSha: shas.get(id)! }));
      saved.forEach(({ id }) => keepThumb(id, shas.get(id)!));
      actions.include(commit, changes, new Map(saved.map(({ id, file }) => [shas.get(id)!, file.size])));
      if (commit.changed) setCommits((now) => [...now, commit.commitSha]);
      onSaved(saved.map(({ path }) => path));
      if (!isPrivate) saved.forEach((item) => void check(item, commit.commitSha));
    },
    [creds, actions, onSaved, isPrivate, check, update],
  );

  const add = useCallback(
    (picked: Picked[], into: string) => {
      if (!picked.length) return;
      const next = planItems(picked, into, files);
      next.forEach(({ id, file, path }) => thumbFromFile(id, file, path));
      setFolder(into);
      // Finished files make way for new ones. Anything unfinished stays.
      setItems((now) => [...now.filter((item) => item.status !== 'saved'), ...next]);
      setCommits((now) => (items.some(inUse) ? now : []));
      void send(next.filter(inUse), into);
    },
    [files, items, send],
  );

  const settle = useCallback(
    (changed: Item[]) => {
      const byId = new Map(changed.map((item) => [item.id, item]));
      setItems((now) => now.map((item) => byId.get(item.id) ?? item));
      void send(changed.filter(inUse), folder);
    },
    [folder, send],
  );

  const answer = useCallback<Uploads['answer']>(
    (wanted, choice) => settle(items.filter((item) => wanted.includes(item.id)).map((item) => answerItem(item, choice, files))),
    [items, files, settle],
  );

  const makeSmaller = useCallback<Uploads['makeSmaller']>(
    async (id) => {
      const item = items.find((each) => each.id === id);
      if (!item) return;
      update(id, { question: null });
      try {
        settle([swapFile({ ...item, question: null }, await shrinkImage(item.file), files)]);
      } catch (error) {
        update(id, { status: 'failed', error: error instanceof Error ? error.message : "This image couldn't be read." });
      }
    },
    [items, files, settle, update],
  );

  const leaveOut = useCallback<Uploads['leaveOut']>((wanted) => setItems((now) => now.filter((item) => !wanted.includes(item.id))), []);

  const tryAgain = useCallback<Uploads['tryAgain']>(
    (wanted) => {
      const again = items.filter((item) => wanted.includes(item.id));
      const taken = new Set(files.map((file) => file.path));
      settle(again.map((item) => ({ ...item, status: 'waiting', error: undefined, progress: 0, question: !item.replaces && taken.has(item.path) ? 'exists' : null })));
    },
    [items, files, settle],
  );

  const dismiss = useCallback(() => {
    checks.current.abort();
    checks.current = new AbortController();
    setItems([]);
    setLinks({});
    setCommits([]);
  }, []);

  const undo = useCallback(() => {
    const saved = items.filter((item) => item.status === 'saved');
    void actions.undo(commits, `Added ${count(saved.length, 'file')}`);
    dismiss();
  }, [actions, commits, items, dismiss]);

  return { items, folder, links, notice, busy: items.some(inUse), commits, add, answer, makeSmaller, leaveOut, tryAgain, undo, dismiss };
}
