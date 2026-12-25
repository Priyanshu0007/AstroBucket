import { describe, expect, it } from 'vitest';
import { toFiles } from '../data/files';
import { fromPaste } from './picked';
import { answerItem, planItems, swapFile } from './plan';

const MB = 1024 * 1024;
const sized = (name: string, size: number) => Object.defineProperty(new File(['x'], name), 'size', { value: size });
const files = toFiles([{ path: 'art/logo.png', sha: 'old', type: 'blob' }]);
const plan = (name: string, size = 10) => planItems([{ file: sized(name, size), path: name }], 'art', files)[0];

describe('what to ask before adding a file', () => {
  it('asks nothing about an ordinary new file', () => {
    expect(plan('new.png')).toMatchObject({ path: 'art/new.png', question: null, replaces: null });
  });

  it('holds files over 20 MB, and refuses files over 100 MB', () => {
    expect(plan('demo.mp4', 34 * MB).question).toBe('too-big-for-link');
    expect(plan('demo.mp4', 101 * MB).question).toBe('too-big');
  });

  it('asks about a taken name, and remembers what it replaces', () => {
    const item = plan('logo.png');
    expect(item.question).toBe('exists');
    expect(answerItem(item, 'replace', files)).toMatchObject({ question: null, replaces: 'old', path: 'art/logo.png' });
    expect(answerItem(item, 'keep-both', files)).toMatchObject({ question: null, replaces: null, path: 'art/logo-2.png' });
  });

  it('asks a big file with a taken name both questions, one after the other', () => {
    expect(answerItem(plan('logo.png', 30 * MB), 'add-anyway', files).question).toBe('exists');
  });

  it('uses the new type when an image is made smaller', () => {
    expect(swapFile(plan('photo.jpeg', 30 * MB), sized('photo.webp', MB), files)).toMatchObject({ path: 'art/photo.webp', question: null });
  });
});

describe('pasting', () => {
  it('names screenshots by when they were pasted, and keeps real names', () => {
    const data = { files: [new File(['x'], 'image.png'), new File(['x'], 'cat.gif')] } as unknown as DataTransfer;
    expect(fromPaste(data, new Date(2026, 11, 25, 9, 5, 7)).map((item) => item.path)).toEqual(['pasted-2026-12-25-090507.png', 'cat.gif']);
  });
});
