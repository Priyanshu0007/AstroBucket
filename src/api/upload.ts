import { fileToBase64 } from './client';
import { commitChanges, createBlob, ensureBranch } from './commit';
import type { CommitResult, FileChange } from './commit';
import { describeError } from './errors';
import { commitMessage, countOrName } from './messages';
import type { RetryOptions } from './request';
import type { GithubCredentials } from './types';

const AT_ONCE = 3;
const LARGEST_FILE = 100 * 1024 * 1024;

export interface UploadInput {
  id: string;
  /** Where the file goes in the bucket, folders included. */
  path: string;
  file: File;
  /** What must be at this path now. Null means nothing. Left out means anything. */
  expected?: string | null;
}

export type UploadUpdate =
  | { status: 'uploading'; progress: number }
  | { status: 'completed'; sha: string }
  | { status: 'failed'; error: string };

interface UploadOptions extends RetryOptions {
  /** The folder the files were added to. Empty for the top of the bucket. */
  folder: string;
  onUpdate: (id: string, update: UploadUpdate) => void;
}

export interface UploadOutcome {
  commit: CommitResult | null;
  /** The ids of files that weren't saved. */
  failed: string[];
}

/** Git refuses a whole commit over one bad name, so these are taken out first. */
const whyNot = ({ path, file }: UploadInput): string | null => {
  const badName = path.split('/').some((part) => part === '' || part === '.' || part === '..' || part.toLowerCase() === '.git');
  if (badName) return "Git doesn't allow this name.";
  if (file.size > LARGEST_FILE) return "Over 100 MB, which GitHub can't store.";
  return null;
};

/** Uploads every file it can, then saves them all in one commit. */
export async function uploadBatch(creds: GithubCredentials, files: UploadInput[], { folder, onUpdate, onWait }: UploadOptions): Promise<UploadOutcome> {
  const failed = new Set<string>();
  const fail = (id: string, error: string) => {
    failed.add(id);
    onUpdate(id, { status: 'failed', error });
  };
  const outcome = (commit: CommitResult | null): UploadOutcome => ({
    commit,
    failed: files.filter(({ id }) => failed.has(id)).map(({ id }) => id),
  });

  const accepted = files.filter((item) => {
    const problem = whyNot(item);
    if (problem) fail(item.id, problem);
    return !problem;
  });
  if (!accepted.length) return outcome(null);

  const stored = new Map<string, FileChange>();
  const storeNext = async (queue: UploadInput[]): Promise<void> => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const { id, path, file, expected } = item;
      try {
        onUpdate(id, { status: 'uploading', progress: 0 });
        const blobSha = await createBlob(creds, await fileToBase64(file), {
          onWait,
          onProgress: (fraction) => onUpdate(id, { status: 'uploading', progress: Math.round(fraction * 100) }),
        });
        onUpdate(id, { status: 'uploading', progress: 100 });
        stored.set(id, { path, blobSha, expected });
      } catch (error) {
        fail(id, describeError(error));
      }
    }
  };

  try {
    await ensureBranch(creds);
    const queue = [...accepted];
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, () => storeNext(queue)));

    const saved = accepted.filter(({ id }) => stored.has(id));
    if (!saved.length) return outcome(null);

    const summary = `Add ${countOrName(saved.map(({ path }) => path))}${folder ? ` to ${folder}` : ''}`;
    const commit = await commitChanges(creds, saved.map(({ id }) => stored.get(id)!), commitMessage('add', summary));
    saved.forEach(({ id }) => onUpdate(id, { status: 'completed', sha: stored.get(id)!.blobSha! }));
    return outcome(commit);
  } catch (error) {
    const reason = describeError(error);
    accepted.filter(({ id }) => !failed.has(id)).forEach(({ id }) => fail(id, reason));
    return outcome(null);
  }
}
