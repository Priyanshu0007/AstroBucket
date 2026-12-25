import { Suspense, lazy, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { whenSignInRefused } from './api/client';
import { describeError } from './api/errors';
import { clearNotice } from './data/notice';
import { finishSignIn } from './data/oauth';
import { lastBucket, markSignInExpired, signInWithCode, useSession, useSignInExpired } from './data/session';
import { TOP, go, hrefFor, useRoute } from './routes';
import { Icon } from './ui/Icon';

const Landing = lazy(() => import('./landing/Landing'));
const SignIn = lazy(() => import('./start/SignIn'));
const ExpiredTray = lazy(() => import('./start/ExpiredTray'));
const Buckets = lazy(() => import('./start/Buckets'));
const NewBucket = lazy(() => import('./start/NewBucket'));
const BucketScreen = lazy(() => import('./bucket/BucketScreen'));

// Read once, before anything draws, because the answer can only be used once.
const answer = finishSignIn(window.location.search);
if (answer) window.history.replaceState(null, '', window.location.pathname + ('code' in answer ? answer.returnTo : hrefFor({ page: 'sign-in' })));
let exchanging = answer && 'code' in answer ? signInWithCode(answer.code) : null;

whenSignInRefused(markSignInExpired);

const Waiting = ({ text }: { text: string }) => <div className="waiting" role="status" style={{ minHeight: '100dvh' }}><Icon name="star" />{text}</div>;

export default function App() {
  const client = useQueryClient();
  const session = useSession();
  const expired = useSignInExpired();
  const route = useRoute();
  const [signingIn, setSigningIn] = useState(exchanging !== null);
  const [problem, setProblem] = useState(answer && 'problem' in answer ? answer.problem : null);

  useEffect(() => {
    if (!exchanging) return;
    exchanging
      .catch((error: unknown) => {
        setProblem(describeError(error));
        go({ page: 'sign-in' }, { replace: true });
      })
      .finally(() => {
        exchanging = null;
        setSigningIn(false);
      });
  }, []);

  // Another account's files must never show from memory.
  const owner = session?.owner;
  useEffect(() => () => client.clear(), [client, owner]);

  const { page } = route;
  useEffect(() => {
    if (page !== 'bucket' && page !== 'history') document.title = 'AstroBucket';
    // Someone signed in has no use for the first pages.
    if (!owner || (page !== 'home' && page !== 'sign-in')) return;
    const last = lastBucket(owner);
    go(last ? { page: 'bucket', bucket: { owner, ...last }, ...TOP } : { page: 'buckets' }, { replace: true });
  }, [owner, page]);

  if (signingIn) return <Waiting text="Signing you in" />;

  let screen;
  if (!session) screen = page === 'home' ? <Landing /> : <SignIn problem={problem} onSignedIn={page === 'sign-in' ? undefined : () => {}} />;
  else if (route.page === 'bucket' || route.page === 'history') {
    const { owner: of, repo, branch } = route.bucket;
    screen = <BucketScreen key={`${of}/${repo}@${branch}`} session={session} route={route} />;
  } else if (page === 'buckets') screen = <Buckets session={session} />;
  else if (page === 'new') screen = <NewBucket session={session} />;
  else screen = null;

  return (
    <Suspense fallback={<Waiting text="Opening AstroBucket" />}>
      {screen}
      {expired && session && <ExpiredTray onSignedIn={() => { clearNotice(); void client.invalidateQueries(); }} />}
    </Suspense>
  );
}
