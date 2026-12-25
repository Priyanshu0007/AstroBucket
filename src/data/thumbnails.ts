import { useEffect, useState } from 'react';
import { fetchBlob } from '../api/client';
import type { GithubCredentials } from '../api/types';
import { readDisk, writeDisk } from './disk';
import type { BucketFile } from './files';
import { MB } from './format';
import { extensionOf, mediaType } from './kinds';

/** Larger images show their kind until they are opened, so a big bucket doesn't download itself. */
const LARGEST = 3 * MB;
const WIDTH = 640;
const AT_ONCE = 4;

interface Saved {
  blob: Blob;
  width: number;
  height: number;
  /** Has see-through corners, like most logos. */
  cutOut?: boolean;
}

export interface Thumb {
  url: string;
  width: number;
  height: number;
  /** Icons and logos are shown whole. Photos and screenshots fill the tile. */
  small: boolean;
}

/** By content ID, so an image is only ever fetched and shrunk once. */
const ready = new Map<string, Thumb>();
const making = new Map<string, Promise<Thumb | null>>();

const local = new Map<string, Saved>();

const queue: (() => void)[] = [];
let running = 0;
const takeTurn = async () => {
  if (running >= AT_ONCE) await new Promise<void>((resolve) => queue.push(resolve));
  running += 1;
};
const endTurn = () => {
  running -= 1;
  queue.shift()?.();
};

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * An address for showing media. An SVG can hold code, and a "blob:" address opened in its
 * own tab would run as this app. A "data:" address never does.
 */
export const showUrl = async (blob: Blob, path: string): Promise<string> => {
  const typed = new Blob([blob], { type: mediaType(path) });
  return extensionOf(path) === 'svg' ? toDataUrl(typed) : URL.createObjectURL(typed);
};

const loadImage = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};

/** Looks at the corners of a tiny copy. */
function hasClearCorners(image: HTMLImageElement): boolean {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, 16, 16);
  return [[0, 0], [15, 0], [0, 15], [15, 15]].every(([x, y]) => context.getImageData(x, y, 1, 1).data[3] < 32);
}

async function shrink(blob: Blob, path: string): Promise<Saved> {
  const url = await showUrl(blob, path);
  try {
    const image = await loadImage(url);
    const { naturalWidth: width, naturalHeight: height } = image;
    const cutOut = extensionOf(path) !== 'svg' && hasClearCorners(image);
    if (extensionOf(path) === 'svg' || extensionOf(path) === 'gif' || width <= WIDTH) {
      return { blob: new Blob([blob], { type: mediaType(path) }), width, height, cutOut };
    }
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = Math.max(1, Math.round((height / width) * WIDTH));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    return { blob: small ?? blob, width, height, cutOut };
  } finally {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
}

async function finish(sha: string, { blob, width, height, cutOut = false }: Saved): Promise<Thumb> {
  const url = blob.type === 'image/svg+xml' ? await toDataUrl(blob) : URL.createObjectURL(blob);
  const thumb = { url, width, height, small: cutOut || Math.max(width, height) <= 256 || (blob.type === 'image/svg+xml' && Math.abs(width - height) < 4) };
  ready.set(sha, thumb);
  return thumb;
}

async function make(creds: GithubCredentials, file: Pick<BucketFile, 'sha' | 'path'>): Promise<Thumb | null> {
  try {
    const saved = await readDisk<Saved>(`thumb/${file.sha}`);
    if (saved) return await finish(file.sha, saved);
    await takeTurn();
    try {
      const small = await shrink(await fetchBlob(creds, file.sha), file.path);
      void writeDisk(`thumb/${file.sha}`, small);
      return await finish(file.sha, small);
    } finally {
      endTurn();
    }
  } catch {
    return null;
  }
}

/** Makes a small picture of a file that is about to be uploaded, under a name of its own until it has a content ID. */
export function thumbFromFile(name: string, file: File, path: string) {
  if (!mediaType(path).startsWith('image/')) return;
  const work = async () => {
    await takeTurn();
    try {
      const small = await shrink(file, path);
      local.set(name, small);
      return await finish(name, small);
    } catch {
      // A picture the browser can't read. It gets the tile for its kind.
      return null;
    } finally {
      endTurn();
    }
  };
  making.set(name, work());
}

/** Gives an uploaded file's picture its content ID, so it is never downloaded again. */
export function keepThumb(name: string, sha: string) {
  const kept = making.get(name)?.then((thumb) => {
    const saved = local.get(name);
    if (!thumb || !saved) return null;
    ready.set(sha, thumb);
    local.delete(name);
    void writeDisk(`thumb/${sha}`, saved);
    return thumb;
  });
  if (kept && !ready.has(sha)) making.set(sha, kept);
}

export const hasThumb = (file: Pick<BucketFile, 'kind' | 'size'>) => file.kind === 'image' && file.size <= LARGEST;

/** A small picture of an image file, or null until there is one. */
export function useThumb(creds: GithubCredentials, file: Pick<BucketFile, 'sha' | 'path' | 'kind' | 'size'> | null): Thumb | null {
  const [, redraw] = useState(0);
  const sha = file && hasThumb(file) ? file.sha : null;
  const path = file?.path ?? '';

  useEffect(() => {
    if (!sha || ready.has(sha)) return;
    let wanted = true;
    // A short wait means tiles that only flash past while scrolling are never fetched.
    const timer = setTimeout(async () => {
      const work = making.get(sha) ?? make(creds, { sha, path });
      making.set(sha, work);
      if ((await work) === null) making.delete(sha);
      if (wanted) redraw((n) => n + 1);
    }, 80);
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
  }, [creds, sha, path]);

  return file?.kind === 'image' ? (ready.get(file.sha) ?? null) : null;
}
