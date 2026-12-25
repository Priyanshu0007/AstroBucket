import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchUserRepos } from '../api/client';
import { describeError } from '../api/errors';
import { signOut, useSavedBuckets } from '../data/session';
import type { Session } from '../data/session';
import { TOP, go, hrefFor } from '../routes';
import { Icon } from '../ui/Icon';
import '../styles/start.css';

const COLOURS = ['k-image', 'k-font', 'k-code', 'k-video'];
/** The same repo always gets the same colour. */
const colourOf = (name: string) => COLOURS[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % COLOURS.length];
/** Drawing hundreds of rows helps nobody. Searching reaches the rest. */
const MOST = 60;

export default function Buckets({ session }: { session: Session }) {
  const [search, setSearch] = useState('');
  const saved = useSavedBuckets(session.owner);
  const { data: repos, error, isPending, refetch } = useQuery({ queryKey: ['repos', session.owner], queryFn: () => fetchUserRepos(session.token), staleTime: 60_000 });

  const matches = useMemo(() => {
    const used = new Set(saved.map((bucket) => bucket.repo.toLowerCase()));
    const words = search.toLowerCase().trim();
    // Buckets already in use come first, then the most recently changed.
    return (repos ?? []).filter((repo) => repo.name.toLowerCase().includes(words)).sort((a, b) => Number(used.has(b.name.toLowerCase())) - Number(used.has(a.name.toLowerCase())));
  }, [repos, search, saved]);
  const usedNames = new Set(saved.map((bucket) => bucket.repo.toLowerCase()));

  return (
    <main className="start picker">
      <header>
        <a className="brand" href={hrefFor({ page: 'home' })}><Icon name="logo" />AstroBucket</a>
        <button type="button" className="pill" onClick={() => { signOut(); go({ page: 'home' }); }}>Sign out</button>
      </header>
      <h1>Choose a bucket</h1>
      <div className="search">
        <Icon name="find" />
        <input type="text" aria-label="Search your repos" placeholder="Search your repos" value={search} autoFocus onChange={(event) => setSearch(event.target.value)} />
      </div>
      <div className="repos">
        {isPending && <div className="waiting" role="status"><Icon name="star" />Getting your repos</div>}
        {error && <div className="nothing"><h2>Your repos didn't load</h2><p>{describeError(error)}</p><div><button type="button" className="pill ink" onClick={() => void refetch()}>Try again</button></div></div>}
        {repos && !matches.length && <div className="nothing"><h2>{search ? `No repo called “${search}”` : 'No repos yet'}</h2><p>{search ? 'Only repos you own are listed here.' : 'Make a new bucket to get started.'}</p></div>}
        <ul>
          {matches.slice(0, MOST).map((repo) => (
            <li key={repo.id}>
              <a className="repo" href={hrefFor({ page: 'bucket', bucket: { owner: repo.owner.login, repo: repo.name, branch: repo.default_branch }, ...TOP })}>
                <span className={`letter ${repo.private ? 'k-other' : colourOf(repo.name)}`} aria-hidden="true">{repo.private ? <Icon name="lock" /> : repo.name[0].toUpperCase()}</span>
                <span className="repo-words"><span className="cut">{repo.name}</span><small>{repo.private ? "Private, so links won't work" : usedNames.has(repo.name.toLowerCase()) ? 'Public, in your buckets' : 'Public'}</small></span>
              </a>
            </li>
          ))}
        </ul>
        {matches.length > MOST && <p className="quiet">and {matches.length - MOST} more. Search to find them.</p>}
      </div>
      <a className="pill coral wide" href={hrefFor({ page: 'new' })}><Icon name="plus" />New bucket</a>
    </main>
  );
}
