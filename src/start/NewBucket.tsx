import { HttpError } from '../api/http';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createRepo } from '../api/client';
import { describeError } from '../api/errors';
import type { Session } from '../data/session';
import { TOP, back, go } from '../routes';
import { Icon } from '../ui/Icon';
import '../styles/start.css';

const nameProblem = (name: string) =>
  !name ? 'Give it a name.' : !/^[\w.-]+$/.test(name) ? 'Use letters, numbers, dots, dashes and underscores.' : name.length > 100 ? 'Use 100 letters or fewer.' : null;

function whyNot(error: unknown): string {
  if (error instanceof HttpError) {
    const data = error.response?.data as { message?: string; errors?: { message?: string }[] } | undefined;
    if (error.response?.status === 422 && data?.errors?.some((each) => each.message?.includes('already exists'))) return 'You already have a repo with this name.';
    if (error.response?.status === 403 && data?.message?.includes('Resource not accessible')) return 'Your token can\'t make repos. Give it "Administration: Read and write", or make the repo on GitHub and choose it here.';
  }
  return describeError(error);
}

export default function NewBucket({ session }: { session: Session }) {
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setPrivate] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const wrong = nameProblem(name.trim());

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (wrong) return;
    setBusy(true);
    setProblem(null);
    try {
      const repo = await createRepo(session.token, { name: name.trim(), description: description.trim(), private: isPrivate });
      void client.invalidateQueries({ queryKey: ['repos'] });
      client.setQueryData(['repo', repo.owner.login, repo.name], repo);
      go({ page: 'bucket', bucket: { owner: repo.owner.login, repo: repo.name, branch: repo.default_branch || 'main' }, ...TOP }, { replace: true });
    } catch (error) {
      setProblem(whyNot(error));
      setBusy(false);
    }
  };

  return (
    <main className="start picker">
      <header>
        <button type="button" className="round" aria-label="Back" onClick={() => back({ page: 'buckets' })}><Icon name="left" /></button>
      </header>
      <h1>New bucket</h1>
      <p>This makes a new repo in your GitHub account.</p>
      <form onSubmit={(event) => void submit(event)}>
        <label className="label">Name<input className="field" value={name} autoFocus autoComplete="off" spellCheck={false} placeholder="my-files" aria-invalid={tried && Boolean(wrong)} onChange={(event) => setName(event.target.value)} /></label>
        {wrong && (tried || name) && <p role="alert">{wrong}</p>}
        <label className="label">What it's for, if you like<input className="field" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <div>
          <div className="choice" role="group" aria-label="Who can see it">
            <button type="button" aria-pressed={!isPrivate} onClick={() => setPrivate(false)}>Public</button>
            <button type="button" aria-pressed={isPrivate} onClick={() => setPrivate(true)}>Private</button>
          </div>
          <p className={isPrivate ? 'say' : 'quiet'}>{isPrivate ? "Links don't work for a private repo. You can still store and download files." : 'Anyone with a link can open the file, and anyone can see the repo.'}</p>
        </div>
        {problem && <p className="say" role="alert">{problem}</p>}
        <button type="submit" className="pill coral wide" disabled={busy}>{busy ? 'Making it' : 'Make the bucket'}</button>
      </form>
    </main>
  );
}
