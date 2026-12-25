import type { GithubCredentials } from '../api/types';
import { setPrefs, usePrefs } from '../data/prefs';
import type { Theme } from '../data/prefs';
import { forgetBucket, lastBucket, signOut, useSavedBuckets } from '../data/session';
import { TOP, go, hrefFor } from '../routes';
import { Icon } from '../ui/Icon';
import { Menu } from '../ui/Menu';

const THEMES: { theme: Theme; label: string }[] = [
  { theme: 'light', label: 'Light' },
  { theme: 'dark', label: 'Dark' },
  { theme: 'auto', label: 'Automatic' },
];

export function ThemePicker() {
  const { theme } = usePrefs();
  return (
    <div className="choice" role="group" aria-label="Appearance">
      {THEMES.map((each) => (
        <button key={each.theme} type="button" aria-pressed={theme === each.theme} onClick={() => setPrefs({ theme: each.theme })}>{each.label}</button>
      ))}
    </div>
  );
}

export function BucketMenu({ creds }: { creds: GithubCredentials }) {
  const buckets = useSavedBuckets(creds.owner);
  const isHere = (bucket: { repo: string; branch: string }) => bucket.repo === creds.repo && bucket.branch === creds.branch;

  const remove = () => {
    forgetBucket(creds.owner, creds);
    const next = lastBucket(creds.owner);
    go(next ? { page: 'bucket', bucket: { owner: creds.owner, ...next }, ...TOP } : { page: 'buckets' });
  };

  return (
    <Menu
      label={`${creds.repo}. Switch bucket, appearance, sign out`}
      className="bucket-name"
      button={<><Icon name="logo" /><span className="cut">{creds.repo}</span><Icon name="down" className="tiny" /></>}
    >
      {(close) => (
        <>
          {buckets.map((bucket) => (
            <a key={`${bucket.repo}@${bucket.branch}`} className="row" href={hrefFor({ page: 'bucket', bucket: { owner: creds.owner, ...bucket }, ...TOP })} aria-current={isHere(bucket)} onClick={close}>
              <span className="cut">{bucket.repo}</span>
              {bucket.branch !== 'main' && <span className="quiet cut">{bucket.branch}</span>}
            </a>
          ))}
          <hr />
          <a className="row" href={hrefFor({ page: 'buckets' })}><Icon name="find" />Choose another bucket</a>
          <a className="row" href={hrefFor({ page: 'new' })}><Icon name="plus" />New bucket</a>
          <a className="row" href={`https://github.com/${creds.owner}/${creds.repo}`} target="_blank" rel="noreferrer"><Icon name="out" />Open on GitHub</a>
          <button type="button" className="row" onClick={remove}><Icon name="close" />Remove from this list</button>
          <hr />
          <ThemePicker />
          <button type="button" className="row" onClick={() => { signOut(); go({ page: 'home' }); }}><Icon name="move" />Sign out</button>
        </>
      )}
    </Menu>
  );
}
