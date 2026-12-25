import { beforeEach, describe, expect, it } from 'vitest';
import { moveChanges, removeChanges } from './changes';
import { apiClient } from './client';
import { commitChanges, ConflictError, readBucket } from './commit';
import { resetPause } from './request';
import type { GithubTreeItem } from './types';
import { createFakeGithub } from '../test/fakeGithub';
import type { FakeGithub } from '../test/fakeGithub';

const creds = { token: 't', owner: 'me', repo: 'bucket', branch: 'main' };
let github: FakeGithub;
let tree: GithubTreeItem[];

/** The list holds files only, so anything that isn't in it is a folder. */
const item = (path: string) => {
  const found = tree.find((entry) => entry.path === path);
  return { path, sha: found?.sha ?? '', type: found ? ('file' as const) : ('dir' as const) };
};

beforeEach(async () => {
  resetPause();
  github = createFakeGithub({
    'a.svg': 'a',
    'icons/.gitkeep': '',
    'icons/b.svg': 'b',
    'icons/deep/c.svg': 'c',
    'icons-old/a.svg': 'old',
  });
  apiClient.transport = github.transport;
  tree = (await readBucket(creds)).items;
});

describe('removeChanges', () => {
  it('deletes a folder with everything in it, including hidden placeholder files', async () => {
    await commitChanges(creds, removeChanges(tree, [item('icons')]), 'Delete icons');
    expect(Object.keys(github.files())).toEqual(['a.svg', 'icons-old/a.svg']);
    expect(github.commits).toHaveLength(1);
  });

  it('deletes files and folders together, once each', () => {
    const paths = removeChanges(tree, [item('icons'), item('icons/b.svg'), item('a.svg')]).map((change) => change.path);
    expect(paths.sort()).toEqual(['a.svg', 'icons/.gitkeep', 'icons/b.svg', 'icons/deep/c.svg']);
  });

  it('deletes a file even before the full list has loaded', () => {
    expect(removeChanges([], [item('a.svg')])).toEqual([{ path: 'a.svg', blobSha: null, expected: github.shaOf('a.svg') }]);
  });
});

describe('moveChanges', () => {
  it('moves a file without downloading it', async () => {
    github.setMode('a.svg', '100755');
    tree = (await readBucket(creds)).items;
    github.requests.length = 0;

    await commitChanges(creds, moveChanges(tree, item('a.svg'), 'icons/a.svg'), 'Move a.svg');

    expect(github.files()).toMatchObject({ 'icons/a.svg': 'a' });
    expect(github.files()['a.svg']).toBeUndefined();
    expect(github.mode('icons/a.svg')).toBe('100755');
    expect(github.commits).toHaveLength(1);
    expect(github.requests.filter((name) => /blobs|contents/.test(name))).toEqual([]);
  });

  it('moves a whole folder', async () => {
    await commitChanges(creds, moveChanges(tree, item('icons'), 'brand/icons'), 'Move icons');
    expect(Object.keys(github.files())).toEqual(['a.svg', 'brand/icons/.gitkeep', 'brand/icons/b.svg', 'brand/icons/deep/c.svg', 'icons-old/a.svg']);
  });

  it('refuses to move a folder into itself', () => {
    expect(() => moveChanges(tree, item('icons'), 'icons/deep/icons')).toThrow("A folder can't be moved into itself.");
  });

  it('refuses to move onto a taken name unless told to overwrite', async () => {
    await expect(commitChanges(creds, moveChanges(tree, item('a.svg'), 'icons-old/a.svg'), 'm')).rejects.toBeInstanceOf(ConflictError);
    expect(github.files()['a.svg']).toBe('a');

    await commitChanges(creds, moveChanges(tree, item('a.svg'), 'icons-old/a.svg', true), 'm');
    expect(github.files()['icons-old/a.svg']).toBe('a');
    expect(github.files()['a.svg']).toBeUndefined();
  });

  it('refuses to move a file that changed since the list was loaded', async () => {
    github.commitFromElsewhere({ 'a.svg': 'newer' });
    await expect(commitChanges(creds, moveChanges(tree, item('a.svg'), 'b.svg'), 'm')).rejects.toBeInstanceOf(ConflictError);
    expect(github.files()['a.svg']).toBe('newer');
  });
});
