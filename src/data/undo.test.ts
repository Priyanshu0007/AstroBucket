import { beforeEach, describe, expect, it } from 'vitest';
import { moveChanges, removeChanges } from '../api/changes';
import { apiClient, fetchCommits } from '../api/client';
import { commitChanges, readBucket } from '../api/commit';
import { commitMessage } from '../api/messages';
import { resetPause } from '../api/request';
import { uploadBatch } from '../api/upload';
import { createFakeGithub } from '../test/fakeGithub';
import type { FakeGithub } from '../test/fakeGithub';
import { readCommitMessage } from './history';
import { planUndo } from './undo';

const creds = { token: 't', owner: 'me', repo: 'bucket', branch: 'main' };
const start = { 'a.txt': 'a', 'icons/b.svg': 'b', 'icons/c.svg': 'c' };
let github: FakeGithub;

const items = async () => (await readBucket(creds)).items;
const undo = async (commitSha: string) => {
  const plan = await planUndo(creds, commitSha, (await readBucket(creds)).commitSha!);
  if (!plan.clashes.length) await commitChanges(creds, plan.changes, 'undo');
  return plan;
};

beforeEach(() => {
  resetPause();
  github = createFakeGithub(start);
  apiClient.transport = github.transport;
});

describe('undo', () => {
  it('takes back an upload of 25 files, and puts back one it replaced', async () => {
    const files = Array.from({ length: 24 }, (_, i) => ({ id: String(i), path: `new/${i}.txt`, file: new File([`${i}`], 'f') }));
    const { commit } = await uploadBatch(creds, [...files, { id: 'a', path: 'a.txt', file: new File(['changed'], 'a.txt') }], { folder: '', onUpdate: () => {} });
    expect(github.commits).toHaveLength(1);
    await undo(commit!.commitSha);
    expect(github.files()).toEqual(start);
    expect(github.commits).toHaveLength(2);
  });

  it('takes back a move and a delete', async () => {
    const moved = await commitChanges(creds, moveChanges(await items(), { path: 'icons', sha: '', type: 'dir' }, 'brand'), 'move');
    await undo(moved.commitSha);
    expect(github.files()).toEqual(start);
    const removed = await commitChanges(creds, removeChanges(await items(), [{ path: 'icons', sha: '', type: 'dir' }]), 'delete');
    await undo(removed.commitSha);
    expect(github.files()).toEqual(start);
  });

  it('leaves later work on other files alone', async () => {
    const removed = await commitChanges(creds, removeChanges(await items(), [{ path: 'a.txt', sha: github.shaOf('a.txt'), type: 'file' }]), 'delete');
    github.commitFromElsewhere({ 'later.txt': 'later' });
    await undo(removed.commitSha);
    expect(github.files()).toEqual({ ...start, 'later.txt': 'later' });
  });

  it('names a file that changed again, and changes nothing', async () => {
    const { commit } = await uploadBatch(creds, [{ id: 'a', path: 'a.txt', file: new File(['two'], 'a.txt') }], { folder: '', onUpdate: () => {} });
    github.commitFromElsewhere({ 'a.txt': 'three' });
    expect((await undo(commit!.commitSha)).clashes).toEqual(['a.txt']);
    expect(github.files()['a.txt']).toBe('three');
  });

  it('does nothing the second time', async () => {
    const removed = await commitChanges(creds, removeChanges(await items(), [{ path: 'a.txt', sha: github.shaOf('a.txt'), type: 'file' }]), 'delete');
    await undo(removed.commitSha);
    expect((await undo(removed.commitSha)).changes).toEqual([]);
  });
});

describe('the bucket list', () => {
  it('costs one request when nothing has changed', async () => {
    const known = await readBucket(creds);
    github.requests.length = 0;
    expect(await readBucket(creds, known)).toBe(known);
    expect(github.requests).toEqual(['GET git/ref/heads/main']);
  });

  it('is empty for a repo with no commits', async () => {
    github = createFakeGithub(null);
    apiClient.transport = github.transport;
    expect(await readBucket(creds)).toEqual({ commitSha: null, items: [], truncated: false });
    expect(await fetchCommits(creds)).toEqual([]);
  });
});

describe('history', () => {
  it('reads our commits as sentences and leaves others as they are', () => {
    expect(readCommitMessage(commitMessage('add', 'Add 3 files to icons'))).toEqual({ text: 'Added 3 files to icons', action: 'add' });
    expect(readCommitMessage(commitMessage('undo', 'Undo: Deleted logo.png'))).toEqual({ text: 'Undid: Deleted logo.png', action: 'undo' });
    expect(readCommitMessage('Add things\n\nby hand')).toEqual({ text: 'Add things', action: null });
  });

  it('lists only the commits that touched a file', async () => {
    github.commitFromElsewhere({ 'a.txt': 'two' }, 'Second');
    github.commitFromElsewhere({ 'z.txt': 'z' }, 'Unrelated');
    expect((await fetchCommits(creds, { path: 'a.txt' })).map((commit) => commit.message)).toEqual(['Second', 'Initial commit']);
  });
});
