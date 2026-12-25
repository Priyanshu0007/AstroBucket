import { freeName, joinPath } from '../data/files';
import type { BucketFile } from '../data/files';
import { MB } from '../data/format';
import { extensionOf } from '../data/kinds';
import { LARGEST_LINK } from '../data/links';
import type { Picked } from './picked';

export const LARGEST_FILE = 100 * MB;

export type Question =
  /** Links stop working above 20 MB. */
  | 'too-big-for-link'
  /** GitHub refuses it. */
  | 'too-big'
  | 'exists';

export interface Item {
  id: string;
  file: File;
  path: string;
  question: Question | null;
  /** The content ID this will replace, or null when the name is free. */
  replaces: string | null;
  status: 'waiting' | 'uploading' | 'saved' | 'failed';
  progress: number;
  error?: string;
  sha?: string;
}

let ids = 0;

const ask = (file: File, path: string, taken: Map<string, BucketFile>, bigIsFine = false): Question | null => {
  if (file.size > LARGEST_FILE) return 'too-big';
  if (file.size > LARGEST_LINK && !bigIsFine) return 'too-big-for-link';
  return taken.has(path) ? 'exists' : null;
};

/** Decides which files can go straight in, and what to ask about the rest. */
export function planItems(picked: Picked[], folder: string, files: BucketFile[]): Item[] {
  const taken = new Map(files.map((file) => [file.path, file]));
  return picked.map(({ file, path }) => {
    const target = joinPath(folder, path);
    return { id: `new-${++ids}`, file, path: target, question: ask(file, target, taken), replaces: null, status: 'waiting', progress: 0 };
  });
}

export type Answer = 'add-anyway' | 'replace' | 'keep-both';

/** Applies an answer. A big file whose name is also taken gets asked the second question next. */
export function answerItem(item: Item, answer: Answer, files: BucketFile[]): Item {
  const taken = new Map(files.map((file) => [file.path, file]));
  if (answer === 'add-anyway') return { ...item, question: ask(item.file, item.path, taken, true) };
  if (answer === 'replace') return { ...item, question: null, replaces: taken.get(item.path)?.sha ?? null };
  return { ...item, question: null, path: freeName(item.path, (path) => taken.has(path)) };
}

/** Uses a smaller version in place of the original. */
export function swapFile(item: Item, file: File, files: BucketFile[]): Item {
  const path = item.path.slice(0, item.path.length - extensionOf(item.path).length) + extensionOf(file.name);
  return { ...item, file, path, question: ask(file, path, new Map(files.map((each) => [each.path, each]))) };
}
