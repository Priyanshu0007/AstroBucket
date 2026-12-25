import { fetchBlob } from '../api/client';
import type { GithubCredentials } from '../api/types';
import type { BucketFile } from '../data/files';
import { nameOf } from '../data/files';

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const downloadFile = async (creds: GithubCredentials, file: BucketFile) => saveBlob(await fetchBlob(creds, file.sha), nameOf(file.path));

export interface ZipResult {
  /** Files GitHub wouldn't give us, so they aren't in the ZIP. */
  missing: string[];
}

/** Puts files in one ZIP. A file that can't be read is left out and named, never dropped quietly. */
export async function downloadZip(creds: GithubCredentials, files: BucketFile[], name: string, onProgress: (done: number) => void): Promise<ZipResult> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const missing: string[] = [];
  const queue = [...files];
  let done = 0;
  const next = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      try {
        zip.file(file.path, await fetchBlob(creds, file.sha));
      } catch {
        missing.push(file.path);
      }
      onProgress(++done);
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  if (missing.length < files.length) saveBlob(await zip.generateAsync({ type: 'blob' }), `${name}.zip`);
  return { missing };
}
