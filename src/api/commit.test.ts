import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './client';
import { commitChanges, ConflictError, createBlob } from './commit';
import type { FileChange } from './commit';
import { resetPause } from './request';
import { createFakeGithub } from '../test/fakeGithub';
import type { FakeGithub } from '../test/fakeGithub';

const creds = { token: 't', owner: 'me', repo: 'bucket', branch: 'main' };
let github: FakeGithub;

const use = (files: Record<string, string> | null) => {
  github = createFakeGithub(files);
  apiClient.defaults.adapter = github.adapter;
};
const put = async (path: string, content: string, extra: Partial<FileChange> = {}): Promise<FileChange> => ({
  path,
  blobSha: await createBlob(creds, btoa(content)),
  ...extra,
});
const branchUpdates = () => github.requests.filter((name) => name.startsWith('PATCH')).length;

beforeEach(() => {
  resetPause();
  use({ 'a.txt': 'a', 'old.txt': 'old' });
});
afterEach(() => vi.useRealTimers());

describe('commitChanges', () => {
  it('makes one commit for many changes', async () => {
    const changes: FileChange[] = [{ path: 'old.txt', blobSha: null }];
    for (let i = 0; i < 25; i++) changes.push(await put(`icons/${i}.svg`, `icon ${i}`));

    const result = await commitChanges(creds, changes, 'Add 25 files');

    expect(github.commits).toHaveLength(1);
    expect(github.commits[0]).toMatchObject({ sha: result.commitSha, parents: [result.parentSha], message: 'Add 25 files' });
    expect(result.changed).toBe(true);
    expect(Object.keys(github.files())).toHaveLength(26);
    expect(github.files()['icons/24.svg']).toBe('icon 24');
    expect(github.files()['old.txt']).toBeUndefined();
  });

  it('keeps a change made elsewhere at the same time', async () => {
    const change = await put('mine.txt', 'mine');
    github.beforeBranchMoves(() => {
      github.beforeBranchMoves(null);
      github.commitFromElsewhere({ 'theirs.txt': 'theirs' });
    });

    await commitChanges(creds, [change], 'Add mine');

    expect(github.files()).toEqual({ 'a.txt': 'a', 'old.txt': 'old', 'mine.txt': 'mine', 'theirs.txt': 'theirs' });
  });

  it('gives up after three tries when the branch keeps moving', async () => {
    const change = await put('mine.txt', 'mine');
    let n = 0;
    github.beforeBranchMoves(() => github.commitFromElsewhere({ [`theirs-${n++}.txt`]: 'x' }));

    await expect(commitChanges(creds, [change], 'Add mine')).rejects.toThrow();

    expect(branchUpdates()).toBe(3);
    expect(github.files()['mine.txt']).toBeUndefined();
  });

  it('refuses to overwrite a file that must not exist', async () => {
    const change = await put('a.txt', 'new', { expected: null });
    const error = await commitChanges(creds, [change], 'Add a').catch((e) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect(error.paths).toEqual(['a.txt']);
    expect(github.commits).toHaveLength(0);
  });

  it('refuses when a file changed since it was read', async () => {
    const seen = github.shaOf('a.txt');
    github.commitFromElsewhere({ 'a.txt': 'changed' });
    const error = await commitChanges(creds, [{ path: 'a.txt', blobSha: null, expected: seen }], 'Delete a').catch((e) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect(github.files()['a.txt']).toBe('changed');
  });

  it('refuses to put a file inside another file, or in place of a folder', async () => {
    use({ a: 'file', 'folder/b.txt': 'b' });
    await expect(commitChanges(creds, [await put('a/b', 'x')], 'm')).rejects.toBeInstanceOf(ConflictError);
    await expect(commitChanges(creds, [await put('folder', 'x')], 'm')).rejects.toBeInstanceOf(ConflictError);
    expect(github.files()).toEqual({ a: 'file', 'folder/b.txt': 'b' });
  });

  it('skips deleting a file that is already gone', async () => {
    const result = await commitChanges(creds, [{ path: 'gone.txt', blobSha: null, expected: 'whatever' }], 'Delete gone');
    expect(result.changed).toBe(false);
    expect(github.commits).toHaveLength(0);
  });

  it('makes no commit when nothing changes', async () => {
    const result = await commitChanges(creds, [await put('a.txt', 'a')], 'Same');
    expect(result.changed).toBe(false);
    expect(github.commits).toHaveLength(0);
  });

  it('trusts a commit that landed when the reply was lost', async () => {
    const change = await put('mine.txt', 'mine');
    github.failNext({ match: /^PATCH/, drop: 'after' });

    const result = await commitChanges(creds, [change], 'Add mine');

    expect(result.changed).toBe(true);
    expect(github.commits).toHaveLength(1);
    expect(github.files()['mine.txt']).toBe('mine');
  });

  it('carries on when the connection drops before the branch moves', async () => {
    const change = await put('mine.txt', 'mine');
    github.failNext({ match: /^PATCH/, drop: 'before' });

    await commitChanges(creds, [change], 'Add mine');

    expect(github.commits).toHaveLength(1);
    expect(github.files()['mine.txt']).toBe('mine');
  });

  it('passes on a refusal that is not about the branch moving', async () => {
    github.failNext({ match: /^PATCH/, status: 422, message: 'Protected branch update failed' });
    const error = await commitChanges(creds, [await put('b.txt', 'b')], 'Add b').catch((e) => e);
    expect(error.response.data.message).toBe('Protected branch update failed');
    expect(branchUpdates()).toBe(1);
  });

  it('keeps an executable file executable', async () => {
    github.setMode('a.txt', '100755');
    await commitChanges(creds, [await put('a.txt', 'new')], 'Replace a');
    expect(github.mode('a.txt')).toBe('100755');
  });

  it('can empty a bucket and fill it again', async () => {
    await commitChanges(creds, [{ path: 'a.txt', blobSha: null }, { path: 'old.txt', blobSha: null }], 'Delete all');
    expect(github.files()).toEqual({});
    await commitChanges(creds, [await put('b.txt', 'b')], 'Add b');
    expect(github.files()).toEqual({ 'b.txt': 'b' });
  });

  it('runs two changes to the same bucket one after the other', async () => {
    const [one, two] = [await put('1.txt', '1'), await put('2.txt', '2')];
    await Promise.all([commitChanges(creds, [one], 'One'), commitChanges(creds, [two], 'Two')]);
    expect(github.commits.map((commit) => commit.message)).toEqual(['One', 'Two']);
    expect(branchUpdates()).toBe(2);
  });

  it('still runs the next change after one fails', async () => {
    const bad = await put('a.txt', 'x', { expected: null });
    const good = await put('b.txt', 'b');
    const [first, second] = await Promise.allSettled([commitChanges(creds, [bad], 'Bad'), commitChanges(creds, [good], 'Good')]);
    expect([first.status, second.status]).toEqual(['rejected', 'fulfilled']);
  });
});

describe('waiting for GitHub', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('waits as long as GitHub asks, then carries on', async () => {
    github.failNext({ match: /blobs/, status: 429, headers: { 'retry-after': '2' } });
    const onWait = vi.fn();
    let done = false;
    const upload = createBlob(creds, btoa('x'), { onWait }).then((sha) => ((done = true), sha));

    await vi.advanceTimersByTimeAsync(1500);
    expect(done).toBe(false);
    expect(onWait).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await upload).toMatch(/^[0-9a-f]{40}$/);
  });

  it('waits a minute when GitHub says to slow down without saying for how long', async () => {
    github.failNext({ match: /blobs/, status: 403, message: 'You have exceeded a secondary rate limit.' });
    let done = false;
    const upload = createBlob(creds, btoa('x')).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(59_000);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    await upload;
    expect(done).toBe(true);
  });

  it('does not wait for an hourly limit that is far away', async () => {
    const reset = Math.floor(Date.now() / 1000) + 30 * 60;
    github.failNext({ match: /blobs/, status: 403, message: 'API rate limit exceeded', headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } });
    const outcome = createBlob(creds, btoa('x')).catch((e) => e);
    await vi.advanceTimersByTimeAsync(10);
    expect((await outcome).response.status).toBe(403);
    expect(github.requests).toHaveLength(1);
  });

  it('tries again after a dropped connection, but not after a refusal', async () => {
    github.failNext({ match: /blobs/, drop: 'before' });
    const upload = createBlob(creds, btoa('x'));
    await vi.advanceTimersByTimeAsync(1100);
    await upload;
    expect(github.requests).toHaveLength(2);

    github.failNext({ match: /blobs/, status: 422, message: 'Too large' });
    const refused = createBlob(creds, btoa('y')).catch((e) => e);
    await vi.advanceTimersByTimeAsync(10);
    expect((await refused).response.status).toBe(422);
    expect(github.requests).toHaveLength(3);
  });
});
