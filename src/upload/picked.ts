export interface Picked {
  file: File;
  /** The path inside what was dropped or chosen, so folders keep their shape. */
  path: string;
}

/** Files that operating systems leave in folders and nobody means to upload. */
const CLUTTER = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const useful = ({ file }: Picked) => !CLUTTER.has(file.name);

export const fromInput = (files: FileList): Picked[] =>
  [...files].map((file) => ({ file, path: file.webkitRelativePath || file.name })).filter(useful);

/** Screenshots all arrive called "image.png", so a pasted one is named by when it was pasted. */
export function fromPaste(data: DataTransfer, now = new Date()): Picked[] {
  const two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  return [...data.files].map((file, i) => ({
    file,
    path: /^image\.\w+$/.test(file.name) ? `pasted-${stamp}${i ? `-${i + 1}` : ''}${file.name.slice(5)}` : file.name,
  }));
}

const readFile = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** A folder gives its contents about 100 at a time, and an empty answer means the end. */
async function readFolder(entry: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = entry.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!some.length) return all;
    all.push(...some);
  }
}

async function walk(entry: FileSystemEntry): Promise<Picked[]> {
  const path = entry.fullPath.replace(/^\//, '');
  if (entry.isFile) return [{ file: await readFile(entry as FileSystemFileEntry), path }];
  const inside = await readFolder(entry as FileSystemDirectoryEntry);
  return (await Promise.all(inside.map(walk))).flat();
}

/** Files and whole folders from a drop. The browser empties the drop as soon as this returns, so it reads it first. */
export async function fromDrop(data: DataTransfer): Promise<Picked[]> {
  const files = [...data.files];
  const entries = [...data.items].map((item) => item.webkitGetAsEntry?.() ?? null);
  if (entries.some((entry) => entry === null)) return files.map((file) => ({ file, path: file.name })).filter(useful);
  return (await Promise.all(entries.map((entry) => walk(entry!)))).flat().filter(useful);
}
