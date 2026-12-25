import { describe, expect, it } from 'vitest';
import type { GithubTreeItem } from '../api/types';
import { applyChanges, filesInView, foldersIn, freeName, kindTotals, nameProblem, reverseChanges, sortFiles, subfoldersOf, toFiles } from './files';
import { kindOf, readerFor } from './kinds';

const blob = (path: string, size = 10, sha = `sha-${path}`): GithubTreeItem => ({ path, size, sha, type: 'blob', mode: '100644' });
const items = [blob('b10.png', 5), blob('b2.png', 50), blob('icons/a.svg'), blob('icons/deep/c.woff2'), blob('empty/.gitkeep', 0), blob('clip.mp4', 900)];
const files = toFiles(items);
const paths = (list: { path: string }[]) => list.map((file) => file.path);

describe('the file list', () => {
  it('leaves out placeholders and sorts names the way people count', () => {
    expect(paths(files)).toEqual(['icons/a.svg', 'b2.png', 'b10.png', 'icons/deep/c.woff2', 'clip.mp4']);
  });

  it('finds every folder, empty ones too', () => {
    expect(foldersIn(items)).toEqual(['empty', 'icons', 'icons/deep']);
    expect(subfoldersOf(foldersIn(items), '')).toEqual(['empty', 'icons']);
    expect(subfoldersOf(foldersIn(items), 'icons')).toEqual(['icons/deep']);
  });

  it('shows everything at the top, one folder when it is open, and folders below it in a search', () => {
    const view = { folder: '', kind: null, search: '' };
    expect(filesInView(files, view)).toHaveLength(5);
    expect(paths(filesInView(files, { ...view, folder: 'icons' }))).toEqual(['icons/a.svg']);
    expect(paths(filesInView(files, { ...view, folder: 'icons', search: 'woff' }))).toEqual(['icons/deep/c.woff2']);
    expect(paths(filesInView(files, { ...view, search: 'DEEP icons' }))).toEqual(['icons/deep/c.woff2']);
    expect(paths(filesInView(files, { ...view, kind: 'video' }))).toEqual(['clip.mp4']);
  });

  it('adds up real sizes for each kind', () => {
    expect(kindTotals(files)).toEqual([
      { kind: 'image', count: 3, size: 65 },
      { kind: 'video', count: 1, size: 900 },
      { kind: 'font', count: 1, size: 10 },
    ]);
  });

  it('sorts by size, largest first', () => {
    expect(paths(sortFiles(files, 'size')).slice(0, 2)).toEqual(['clip.mp4', 'b2.png']);
  });

  it('handles 5,000 files well inside 100 ms', () => {
    const many = Array.from({ length: 5000 }, (_, i) => blob(`folder-${i % 40}/file ${i}.png`, i));
    const list = toFiles(many);
    const start = performance.now();
    filesInView(list, { folder: 'folder-3', kind: 'image', search: 'file' });
    kindTotals(list);
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe('changing the list before GitHub answers', () => {
  it('moves, adds and removes, then goes back', () => {
    const changes = [
      { path: 'c.svg', blobSha: 'sha-icons/a.svg' },
      { path: 'icons/a.svg', blobSha: null },
      { path: 'new.txt', blobSha: 'fresh' },
    ];
    const after = applyChanges(items, changes, new Map([['fresh', 77]]));
    expect(after.find((item) => item.path === 'c.svg')?.size).toBe(10);
    expect(after.find((item) => item.path === 'new.txt')?.size).toBe(77);
    expect(paths(after)).not.toContain('icons/a.svg');
    const back = applyChanges(after, reverseChanges(items, changes));
    expect(paths(back).sort()).toEqual(paths(items).sort());
  });
});

describe('names', () => {
  it('finds a free one', () => {
    const taken = new Set(['a/logo.png', 'a/logo-2.png', 'LICENSE', '.env']);
    const free = (path: string) => freeName(path, (each) => taken.has(each));
    expect(free('a/logo.png')).toBe('a/logo-3.png');
    expect(free('LICENSE')).toBe('LICENSE-2');
    expect(free('.env')).toBe('.env-2');
    expect(free('b.png')).toBe('b.png');
  });

  it('refuses ones Git would refuse', () => {
    expect(nameProblem(' ')).toBeTruthy();
    expect(nameProblem('a/b')).toBeTruthy();
    expect(nameProblem('.GIT')).toBeTruthy();
    expect(nameProblem('.github')).toBeNull();
  });

  it('knows kinds and what can show them', () => {
    expect([kindOf('A.PNG'), kindOf('x/y.woff2'), kindOf('embed.min.js'), kindOf('README.md'), kindOf('data.zip'), kindOf('LICENSE')]).toEqual([
      'image', 'font', 'code', 'document', 'other', 'other',
    ]);
    expect([readerFor('a.csv'), readerFor('a.docx'), readerFor('a.ts'), readerFor('a.zip'), readerFor('a.pdf')]).toEqual(['spreadsheet', 'word', 'text', 'none', 'pdf']);
  });
});
