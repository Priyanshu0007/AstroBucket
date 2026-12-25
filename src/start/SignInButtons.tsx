import { useState } from 'react';
import type { FormEvent } from 'react';
import { describeError } from '../api/errors';
import { environmentConfig } from '../config/environmentConfig';
import { startSignIn } from '../data/oauth';
import { signInWithToken } from '../data/session';

/** The two ways in. Used on the sign-in page, and in the tray when a sign-in runs out. */
export function SignInButtons({ onSignedIn }: { onSignedIn: () => void }) {
  const { githubClientId, githubRedirectUri } = environmentConfig;
  const [withToken, setWithToken] = useState(!githubClientId);
  const [token, setToken] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token.trim()) return setProblem('Paste a token first.');
    setBusy(true);
    setProblem(null);
    try {
      await signInWithToken(token.trim());
      onSignedIn();
    } catch (error) {
      const text = describeError(error);
      setProblem(text.includes('sign-in') ? "GitHub didn't accept this token. Check that it's complete and hasn't expired." : text);
    } finally {
      setBusy(false);
    }
  };

  if (!withToken) {
    return (
      <div className="ways">
        <button type="button" className="pill dark wide" onClick={() => window.location.assign(startSignIn(githubClientId, githubRedirectUri))}>Continue with GitHub</button>
        <button type="button" className="pill bare wide" onClick={() => setWithToken(true)}>Use an access token</button>
      </div>
    );
  }
  return (
    <form className="ways" onSubmit={(event) => void submit(event)}>
      <label className="label">Access token<input className="field" type="password" autoComplete="off" spellCheck={false} autoFocus value={token} onChange={(event) => setToken(event.target.value)} /></label>
      <p>
        Make one on <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">GitHub</a> with “Contents: Read and write”. To make new buckets here too, add “Administration: Read and write”. It stays in this browser.
      </p>
      {problem && <p className="say" role="alert">{problem}</p>}
      <button type="submit" className="pill dark wide" disabled={busy}>{busy ? 'Checking' : 'Sign in'}</button>
      {githubClientId && <button type="button" className="pill bare wide" onClick={() => setWithToken(false)}>Back</button>}
    </form>
  );
}
