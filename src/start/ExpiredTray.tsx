import { signOut } from '../data/session';
import { Dialog } from '../ui/Dialog';
import { SignInButtons } from './SignInButtons';
import '../styles/start.css';

/** Sits on top of whatever was open, so nothing is lost while someone signs in again. */
export default function ExpiredTray({ onSignedIn }: { onSignedIn: () => void }) {
  return (
    <Dialog label="Sign in again" className="box expired" onClose={() => {}}>
      <div className="stack">
        <h2>Sign in again</h2>
        <p>GitHub stopped accepting your sign-in. Everything on this page will still be here.</p>
        <SignInButtons onSignedIn={onSignedIn} />
        <button type="button" className="pill bare wide" onClick={signOut}>Sign out</button>
      </div>
    </Dialog>
  );
}
