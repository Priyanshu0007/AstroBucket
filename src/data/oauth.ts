const KEY = 'astrobucket-sign-in';

interface Started {
  state: string;
  /** Where the person was, so signing in brings them back. */
  returnTo: string;
}

/** The GitHub page to send someone to. Remembers a one-time code to check when they come back. */
export function startSignIn(clientId: string, redirectUri: string): string {
  const started: Started = { state: crypto.randomUUID(), returnTo: window.location.hash };
  sessionStorage.setItem(KEY, JSON.stringify(started));
  const query = new URLSearchParams({ client_id: clientId, scope: 'repo read:user', redirect_uri: redirectUri, state: started.state });
  return `https://github.com/login/oauth/authorize?${query}`;
}

export type SignInReturn = { code: string; returnTo: string } | { problem: string } | null;

/**
 * Reads GitHub's answer from the address. Without the one-time code, anyone could send a
 * link that signs a visitor in to the sender's account, and collect what they upload.
 */
export function finishSignIn(search: string): SignInReturn {
  const params = new URLSearchParams(search);
  const code = params.get('code');
  if (!code && !params.get('error')) return null;

  let started: Partial<Started> = {};
  try {
    started = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Partial<Started>;
  } catch {
    // Treated as a sign-in that didn't start here.
  }
  sessionStorage.removeItem(KEY);

  if (!code) return { problem: 'GitHub sign-in was cancelled.' };
  if (!started.state || started.state !== params.get('state')) {
    return { problem: "That sign-in didn't start in this tab, so it was stopped. Try again from here." };
  }
  return { code, returnTo: started.returnTo ?? '' };
}
