import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchCommitFiles, fetchCommits } from '../api/client';
import type { CommitSummary } from '../api/client';
import { describeError } from '../api/errors';
import type { Action } from '../api/messages';
import type { GithubCredentials } from '../api/types';
import { readCommitMessage } from '../data/history';
import { formatWhen } from '../data/format';
import { kindOf } from '../data/kinds';
import type { BucketActions } from '../data/useBucket';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { Picture } from '../ui/Picture';
import '../styles/history.css';

const PAGE = 30;
/** Each picture strip costs a request, so only the newest few get one. */
const WITH_PICTURES = 8;

const LOOKS: Record<Action, { icon: IconName; colour: string }> = {
  add: { icon: 'plus', colour: 'k-mint' },
  delete: { icon: 'bin', colour: 'k-video' },
  move: { icon: 'move', colour: 'k-font' },
  rename: { icon: 'pen', colour: 'k-image' },
  edit: { icon: 'crop', colour: 'k-image' },
  folder: { icon: 'folder', colour: 'k-font' },
  restore: { icon: 'undo', colour: 'k-mint' },
  undo: { icon: 'undo', colour: 'k-code' },
};

function Pictures({ creds, sha }: { creds: GithubCredentials; sha: string }) {
  const { data = [] } = useQuery({ queryKey: ['commit-files', sha], queryFn: () => fetchCommitFiles(creds, sha), staleTime: Infinity });
  const images = data.filter((file) => kindOf(file.path) === 'image').slice(0, 3);
  return (
    <span className="fan">
      {images.map((file) => <span key={file.path}><Picture creds={creds} file={{ ...file, kind: 'image', size: 0 }} /></span>)}
    </span>
  );
}

interface HistoryProps {
  creds: GithubCredentials;
  /** The bucket's current commit. When it changes, there is something new to list. */
  version: string | null;
  readOnly: boolean;
  actions: BucketActions;
  onClose: () => void;
}

export default function History({ creds, version, readOnly, actions, onClose }: HistoryProps) {
  const [undoing, setUndoing] = useState<string | null>(null);
  const { data, error, isPending, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useInfiniteQuery({
    queryKey: ['history', creds.owner, creds.repo, creds.branch, version],
    queryFn: ({ pageParam }) => fetchCommits(creds, { page: pageParam, perPage: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.length === PAGE ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
  });
  const commits = data?.pages.flat() ?? [];

  const undo = async (commit: CommitSummary, text: string) => {
    setUndoing(commit.sha);
    await actions.undo([commit.sha], text);
    setUndoing(null);
  };

  return (
    <section className="history" aria-label="History">
      <header>
        <button type="button" className="round" aria-label="Back to files" autoFocus onClick={onClose}><Icon name="left" /></button>
        <h1>What changed</h1>
        <a className="pill" href={`https://github.com/${creds.owner}/${creds.repo}/commits/${creds.branch}`} target="_blank" rel="noreferrer" aria-label="Open the history on GitHub">GitHub</a>
      </header>
      {isPending && <div className="waiting" role="status"><Icon name="star" />Getting the history</div>}
      {error && !commits.length && (
        <div className="nothing"><h2>The history didn't load</h2><p>{describeError(error)}</p><div><button type="button" className="pill ink" onClick={() => void refetch()}>Try again</button></div></div>
      )}
      {!isPending && !error && !commits.length && <div className="nothing"><h2>Nothing has changed yet</h2><p>Everything you add, move or delete will be listed here, and you can undo it.</p></div>}
      <ol>
        {commits.map((commit, i) => {
          const { text, action } = readCommitMessage(commit.message);
          const look = action && LOOKS[action];
          return (
            <li key={commit.sha}>
              <span className={`mark ${look?.colour ?? 'k-other'}`}><Icon name={look?.icon ?? 'out'} /></span>
              <div><div>{text}</div><p>{formatWhen(commit.date)}{action ? '' : ', made outside AstroBucket'}</p></div>
              {action === 'add' && i < WITH_PICTURES && <Pictures creds={creds} sha={commit.sha} />}
              {action
                ? !readOnly && <button type="button" className="pill" disabled={undoing !== null} onClick={() => void undo(commit, text)}>{undoing === commit.sha ? 'Undoing' : action === 'delete' ? 'Bring back' : 'Undo'}</button>
                : <a className="pill" href={commit.url} target="_blank" rel="noreferrer">See on GitHub</a>}
            </li>
          );
        })}
      </ol>
      {hasNextPage && <button type="button" className="pill wide" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>{isFetchingNextPage ? 'Getting more' : 'Show older changes'}</button>}
    </section>
  );
}
