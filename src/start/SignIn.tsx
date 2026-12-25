import { go, hrefFor } from '../routes';
import { Icon } from '../ui/Icon';
import { SignInButtons } from './SignInButtons';
import '../styles/start.css';

export default function SignIn({ problem, onSignedIn }: { problem: string | null; onSignedIn?: () => void }) {
  return (
    <main className="start sign-in">
      <a className="brand" href={hrefFor({ page: 'home' })}><Icon name="logo" />AstroBucket</a>
      <div className="start-words">
        <h1>Your files, your repo</h1>
        <p>AstroBucket saves files to a GitHub repo you own. We don't keep a copy.</p>
        {problem && <p className="say" role="alert">{problem}</p>}
        <SignInButtons onSignedIn={onSignedIn ?? (() => go({ page: 'home' }, { replace: true }))} />
      </div>
    </main>
  );
}
