import { useQuery } from '@tanstack/react-query';
import { fetchCommits, fetchFileAt } from '../api/client';
import { commitMessage } from '../api/messages';
import type { GithubCredentials } from '../api/types';
import type { BucketFile } from '../data/files';
import { formatWhen } from '../data/format';
import { linkFor } from '../data/links';
import { usePrefs } from '../data/prefs';
import type { BucketActions } from '../data/useBucket';
import { useCopy, useSettled } from '../ui/hooks';
import { Picture } from '../ui/Picture';

const SHOWN = 5;
const BROWSERS_KEEP = 7 * 86_400_000;

interface Version {
  commitSha: string;
  date: string;
  sha: string;
  size: number;
}

/** The commits that changed this file, each with the contents it had then. */
async function fetchVersions(creds: GithubCredentials, path: string): Promise<Version[]> {
  const commits = await fetchCommits(creds, { path, perPage: SHOWN + 1 });
  const found = await Promise.all(commits.map(async ({ sha: commitSha, date }) => {
    const file = await fetchFileAt(creds, path, commitSha);
    return file && { commitSha, date, ...file };
  }));
  // A commit that deleted the file has nothing to show, and one that only changed its settings repeats the last.
  return found.filter((version, i): version is Version => version !== null && version.sha !== found[i + 1]?.sha);
}

interface VersionsProps {
  creds: GithubCredentials;
  file: BucketFile;
  isPrivate: boolean;
  actions: BucketActions;
}

export function Versions({ creds, file, isPrivate, actions }: VersionsProps) {
  const { path, sha } = useSettled(file);
  const { format } = usePrefs();
  const { copied, copy } = useCopy();
  const settled = path === file.path && sha === file.sha;
  const { data, isError } = useQuery({
    queryKey: ['versions', creds.owner, creds.repo, creds.branch, path, sha],
    queryFn: () => fetchVersions(creds, path),
    enabled: settled,
    staleTime: 5 * 60_000,
  });

  if (isError) return <div className="versions"><h3>Older versions</h3><p>GitHub didn't answer. They'll be back when it does.</p></div>;
  if (!data || !settled) return <div className="versions" aria-busy="true"><h3>Older versions</h3><p>Looking for them</p></div>;

  const latest = data[0]?.sha === file.sha ? data[0] : null;
  const older = data.filter((version) => version.sha !== file.sha);
  const recent = latest && older.length > 0 && new Date().getTime() - new Date(latest.date).getTime() < BROWSERS_KEEP;

  return (
    <div className="versions">
      {recent && !isPrivate && (
        <div className="say">
          The usual link can show the old file for up to 12 hours, or 7 days in a browser that already opened it.
          <div className="do">
            <button type="button" onClick={() => copy(linkFor(creds, file, format, latest.commitSha), 'latest')}>{copied === 'latest' ? 'Copied' : 'Copy permanent link'}</button>
          </div>
        </div>
      )}
      <h3>{older.length ? 'Older versions' : 'No older versions'}</h3>
      {!older.length && <p>Replace this file and the old one stays here.</p>}
      <ul>
        {older.map((version) => (
          <li key={version.commitSha} className="version">
            <span className="version-picture"><Picture creds={creds} file={{ ...file, sha: version.sha, size: version.size }} /></span>
            <span className="cut">{formatWhen(version.date)}</span>
            {!isPrivate && (
              <button type="button" aria-label={`Copy the permanent link from ${formatWhen(version.date)}`} onClick={() => copy(linkFor(creds, file, format, version.commitSha), version.commitSha)}>
                {copied === version.commitSha ? 'Copied' : 'Copy'}
              </button>
            )}
            <button
              type="button"
              aria-label={`Restore the version from ${formatWhen(version.date)}`}
              onClick={() =>
                void actions.change(
                  { changes: [{ path: file.path, blobSha: version.sha, expected: file.sha }], message: commitMessage('restore', `Restore ${file.name}`), sizes: new Map([[version.sha, version.size]]) },
                  `Restored ${file.name}`,
                )
              }
            >
              Restore
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
