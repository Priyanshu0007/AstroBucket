import { useState } from 'react';
import poster from '../assets/poster.svg';
import { hrefFor } from '../routes';
import { Icon } from '../ui/Icon';
import { useCopy } from '../ui/hooks';
import { NoticeTray } from '../ui/NoticeTray';
import '../styles/landing.css';

/** A real file in AstroBucket's own repo, so the link people copy works. */
const SAMPLE = 'https://cdn.jsdelivr.net/gh/Priyanshu0007/AstroBucket@master/src/assets/poster.svg';

export default function Landing() {
  const { copied, copy } = useCopy();
  const [deleted, setDeleted] = useState(true);
  const start = hrefFor({ page: 'sign-in' });

  return (
    <main className="landing">
      <header>
        <Icon name="logo" />AstroBucket
        <a className="pill" href={start}>Sign in</a>
      </header>
      <section className="promise">
        <h1>Drop a file, get a link</h1>
        <p>Your GitHub repo holds the files. AstroBucket gives each one a public link you can use anywhere.</p>
        <a className="pill dark" href={start}>Start with GitHub</a>
      </section>
      <section className="sample">
        <div className="sample-picture"><img src={poster} alt="A poster of overlapping rings in green, cream and red on yellow" /></div>
        <h2>poster.svg</h2>
        <div className="link"><span>{SAMPLE.replace('https://', '')}</span></div>
        <button type="button" className={`pill ink wide ${copied ? 'copied' : ''}`} onClick={() => copy(SAMPLE)}><Icon name="star" className="star" />{copied ? 'Copied' : 'Copy link'}</button>
      </section>
      <section className="fits">
        <h2>What fits</h2>
        <dl>
          <div><dt>One file</dt><dd>20 MB</dd></div>
          <div><dt>One bucket</dt><dd>150 MB</dd></div>
          <div><dt>Repo</dt><dd>Public</dd></div>
        </dl>
        <p>Links come from jsDelivr, a free network for open source files. These are its limits.</p>
      </section>
      <section className="undo">
        <h2>Change your mind any time</h2>
        <p>Every upload, move and delete is saved in your repo's history.</p>
        <div role="status">
          <span className="cut">{deleted ? 'Deleted' : 'Brought back'} logo.png</span>
          <button type="button" className="pill" onClick={() => setDeleted(!deleted)}>{deleted ? 'Bring back' : 'Delete again'}</button>
        </div>
      </section>
      <NoticeTray />
    </main>
  );
}
