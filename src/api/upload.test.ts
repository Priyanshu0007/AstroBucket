import { beforeEach, describe, expect, it } from 'vitest';
import { apiClient } from './client';
import { resetPause } from './request';
import { uploadBatch } from './upload';
import type { UploadInput, UploadUpdate } from './upload';
import { createFakeGithub } from '../test/fakeGithub';
import type { FakeGithub } from '../test/fakeGithub';

const creds = { token: 't', owner: 'me', repo: 'bucket', branch: 'main' };
let github: FakeGithub;
let updates: { id: string; update: UploadUpdate; commits: number }[];

const use = (files: Record<string, string> | null) => {
  github = createFakeGithub(files);
  apiClient.transport = github.transport;
};
const input = (path: string, content = path): UploadInput => ({ id: path, path, file: new File([content], path.split('/').pop()!) });
const upload = (files: UploadInput[], folder = '') =>
  uploadBatch(creds, files, { folder, onUpdate: (id, update) => updates.push({ id, update, commits: github.commits.length }) });
const last = (id: string) => updates.filter((entry) => entry.id === id).at(-1)!.update;

beforeEach(() => {
  resetPause();
  updates = [];
  use({ 'a.txt': 'a' });
});

describe('uploadBatch', () => {
  it('saves 25 files as one commit', async () => {
    const files = Array.from({ length: 25 }, (_, i) => input(`icons/${i}.svg`, `icon ${i}`));
    const result = await upload(files, 'icons');
    expect(github.commits).toHaveLength(1);
    expect(result).toMatchObject({ failed: [], commit: { changed: true, commitSha: github.commits[0].sha } });
    expect(Object.keys(github.files())).toHaveLength(26);
    expect(github.files()['icons/7.svg']).toBe('icon 7');
  });

  it('never uploads more than three files at once', async () => {
    await upload(Array.from({ length: 10 }, (_, i) => input(`${i}.txt`)));
    expect(github.mostBlobsAtOnce()).toBe(3);
  });

  it('reports a file as completed only after the commit lands', async () => {
    await upload([input('b.txt'), input('c.txt')]);
    const completed = updates.filter((entry) => entry.update.status === 'completed');
    expect(completed.map((entry) => [entry.id, entry.commits])).toEqual([['b.txt', 1], ['c.txt', 1]]);
    expect(updates.filter((entry) => entry.id === 'b.txt').map((entry) => entry.update)).toEqual([
      { status: 'uploading', progress: 0 },
      { status: 'uploading', progress: 50 },
      { status: 'uploading', progress: 100 },
      { status: 'completed', sha: github.shaOf('b.txt') },
    ]);
  });

  it('saves the rest when one file fails', async () => {
    github.failNext({ match: /blobs/, status: 422, message: 'Too big' });
    const result = await upload([input('1.txt'), input('2.txt'), input('3.txt')]);
    expect(result.failed).toHaveLength(1);
    expect(last(result.failed[0])).toEqual({ status: 'failed', error: 'Too big' });
    expect(github.commits).toHaveLength(1);
    expect(Object.keys(github.files())).toHaveLength(3);
  });

  it('marks every file failed when the commit fails', async () => {
    github.failNext({ match: /^PATCH/, status: 422, message: 'Protected branch update failed' });
    const result = await upload([input('1.txt'), input('2.txt')]);
    expect(result).toEqual({ commit: null, failed: ['1.txt', '2.txt'] });
    expect(last('1.txt')).toEqual({ status: 'failed', error: 'Protected branch update failed' });
    expect(github.files()).toEqual({ 'a.txt': 'a' });
  });

  it('refuses .git folders and files over 100 MB by name, and saves the rest', async () => {
    const huge = input('huge.mov');
    Object.defineProperty(huge.file, 'size', { value: 100 * 1024 * 1024 + 1 });
    const result = await upload([input('site/.git/config'), huge, input('site/index.html')]);
    expect(result.failed).toEqual(['site/.git/config', 'huge.mov']);
    expect(last('site/.git/config')).toEqual({ status: 'failed', error: "Git doesn't allow this name." });
    expect(last('huge.mov')).toEqual({ status: 'failed', error: "Over 100 MB, which GitHub can't store." });
    expect(Object.keys(github.files())).toEqual(['a.txt', 'site/index.html']);
  });

  it('sends nothing when no file can be saved', async () => {
    const result = await upload([input('.git/config')]);
    expect(result).toEqual({ commit: null, failed: ['.git/config'] });
    expect(github.requests).toEqual([]);
  });

  it('uploads into a repo with no commits yet', async () => {
    use(null);
    const result = await upload([input('first.txt', 'hello')]);
    expect(result.failed).toEqual([]);
    expect(github.files()['first.txt']).toBe('hello');
  });

  it('replaces a file that already exists', async () => {
    await upload([input('a.txt', 'new')]);
    expect(github.files()).toEqual({ 'a.txt': 'new' });
  });

  it('counts a file as completed when the bucket already has it', async () => {
    const result = await upload([input('a.txt', 'a')]);
    expect(result.commit?.changed).toBe(false);
    expect(last('a.txt')).toEqual({ status: 'completed', sha: github.shaOf('a.txt') });
  });

  it('keeps names with spaces, # and accents, and empty and binary files', async () => {
    const bytes = new Uint8Array([0, 255, 128, 10]);
    await upload([input('my logo #1 é.svg', 'x'), input('empty.txt', ''), { id: 'bin', path: 'bin', file: new File([bytes], 'bin') }]);
    expect(github.files()).toMatchObject({ 'my logo #1 é.svg': 'x', 'empty.txt': '', bin: '\u0000\u00ff\u0080\n' });
  });

  it.each([
    [['icons/logo.png'], 'icons', 'Add logo.png to icons'],
    [['icons/a.png', 'icons/b.png', 'icons/c.png'], 'icons', 'Add 3 files to icons'],
    [['a.png', 'b.png', 'c.png'], '', 'Add 3 files'],
    [['logo.png'], '', 'Add logo.png'],
  ])('writes a clear commit message for %j', async (paths, folder, summary) => {
    await upload(paths.map((path) => input(path)), folder);
    expect(github.commits[0].message).toBe(`${summary}\n\nAstroBucket-Action: add`);
  });

  it('counts only the files it saved in the commit message', async () => {
    await upload([input('.git/config'), input('b.txt')]);
    expect(github.commits[0].message).toMatch(/^Add b\.txt\n/);
  });
});
