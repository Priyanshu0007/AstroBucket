import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { fetchBlob } from '../api/client';
import { describeError } from '../api/errors';
import type { GithubCredentials } from '../api/types';
import { LinkControls } from '../bucket/LinkControls';
import type { BucketFile } from '../data/files';
import { formatSize } from '../data/format';
import { readerFor } from '../data/kinds';
import { showUrl } from '../data/thumbnails';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import '../styles/preview.css';

const Markdown = lazy(() => import('./Markdown'));
const Spreadsheet = lazy(() => import('./Spreadsheet'));
const Word = lazy(() => import('./Word'));

/** Showing more text than this makes the browser stall. */
const LONGEST_TEXT = 400_000;
const ZOOMS = [1, 1.5, 2, 3, 4];

function Media({ blob, file }: { blob: Blob; file: BucketFile }) {
  const [url, setUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0);
  const [failed, setFailed] = useState(false);
  const reader = readerFor(file.path);

  useEffect(() => {
    let made: string | null = null;
    let active = true;
    void showUrl(blob, file.path).then((next) => {
      made = next;
      if (active) setUrl(next);
      else if (next.startsWith('blob:')) URL.revokeObjectURL(next);
    });
    return () => {
      active = false;
      if (made?.startsWith('blob:')) URL.revokeObjectURL(made);
    };
  }, [blob, file.path]);

  if (failed) return <NoPreview file={file} />;
  if (!url) return null;
  if (reader === 'image') {
    return (
      <>
        <div className="show-image" data-zoomed={zoom > 0 || undefined}>
          <img src={url} alt={file.name} style={zoom ? { width: `${ZOOMS[zoom] * 100}%`, maxWidth: 'none', maxHeight: 'none' } : undefined} onError={() => setFailed(true)} />
        </div>
        <div className="zoom">
          <button type="button" className="round well" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}><Icon name="zoomOut" /></button>
          <button type="button" className="round well" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}><Icon name="zoomIn" /></button>
        </div>
      </>
    );
  }
  if (reader === 'video') return <video className="show-video" src={url} controls autoPlay onError={() => setFailed(true)} />;
  if (reader === 'audio') return <div className="show-audio k-audio"><Icon name="audio" /><audio src={url} controls onError={() => setFailed(true)} /></div>;
  return <iframe className="show-page" src={url} title={file.name} />;
}

function Text({ blob }: { blob: Blob }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void blob.text().then((next) => active && setText(next));
    return () => {
      active = false;
    };
  }, [blob]);
  if (text === null) return null;
  return (
    <div className="show-text">
      {text.length > LONGEST_TEXT && <p className="say">This file is long, so only the start is shown. Download it to see the rest.</p>}
      <pre tabIndex={0}><code>{text.slice(0, LONGEST_TEXT)}</code></pre>
    </div>
  );
}

function Font({ blob, file }: { blob: Blob; file: BucketFile }) {
  const [family, setFamily] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const name = `preview-${file.sha}`;
    let face: FontFace | null = null;
    let active = true;
    void blob
      .arrayBuffer()
      .then((data) => new FontFace(name, data).load())
      .then((loaded) => {
        if (!active) return;
        face = loaded;
        document.fonts.add(loaded);
        setFamily(name);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (face) document.fonts.delete(face);
    };
  }, [blob, file.sha]);
  if (failed) return <NoPreview file={file} />;
  return (
    <div className="show-font k-font" style={family ? { fontFamily: `"${family}"` } : { visibility: 'hidden' }}>
      <b>Ag</b>
      <p>ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789</p>
      <p>The quick brown fox jumps over the lazy dog.</p>
    </div>
  );
}

const NoPreview = ({ file }: { file: BucketFile }) => (
  <div className="show-none">
    <Icon name={file.kind} />
    <h3>This kind of file can't be shown here</h3>
    <p>Its link still works, and you can download it.</p>
  </div>
);

function Content({ creds, file }: { creds: GithubCredentials; file: BucketFile }) {
  const [state, setState] = useState<{ blob?: Blob; error?: string; progress?: number }>({});
  const [tries, setTries] = useState(0);
  const reader = readerFor(file.path);

  useEffect(() => {
    if (reader === 'none') return;
    let active = true;
    fetchBlob(creds, file.sha, (progress) => active && setState({ progress })).then(
      (blob) => active && setState({ blob }),
      (error: unknown) => active && setState({ error: describeError(error) }),
    );
    return () => {
      active = false;
    };
  }, [creds, file.sha, reader, tries]);

  if (reader === 'none') return <NoPreview file={file} />;
  if (state.error) {
    return (
      <div className="show-none">
        <h3>{file.name} didn't load</h3>
        <p>{state.error}</p>
        <button type="button" className="pill ink" onClick={() => { setState({}); setTries(tries + 1); }}>Try again</button>
      </div>
    );
  }
  const { blob } = state;
  const waiting = <div className="waiting" role="status"><Icon name="star" />Getting {file.name}{state.progress ? `, ${Math.round(state.progress * 100)}%` : ''}</div>;
  if (!blob) return waiting;
  return (
    <Suspense fallback={waiting}>
      {reader === 'markdown' ? <Markdown blob={blob} />
        : reader === 'spreadsheet' ? <Spreadsheet blob={blob} />
        : reader === 'word' ? <Word blob={blob} />
        : reader === 'text' ? <Text blob={blob} />
        : reader === 'font' ? <Font blob={blob} file={file} />
        : <Media blob={blob} file={file} />}
    </Suspense>
  );
}

interface PreviewProps {
  creds: GithubCredentials;
  file: BucketFile;
  files: BucketFile[];
  isPrivate: boolean;
  onShow: (file: BucketFile) => void;
  onDownload: () => void;
  onClose: () => void;
}

/** The card, grown to fill the window. */
export default function Preview({ creds, file, files, isPrivate, onShow, onDownload, onClose }: PreviewProps) {
  const at = files.findIndex((each) => each.path === file.path);
  const inside = useRef<HTMLDivElement>(null);
  // The arrow keys work as soon as it opens.
  useEffect(() => inside.current?.focus(), []);
  const show = (by: number) => {
    const next = files[at + by];
    if (at !== -1 && next) onShow(next);
  };

  return (
    <Dialog label={file.name} className="full" onClose={onClose}>
      <div
        className="full-inside"
        onKeyDown={(event) => {
          // Arrow keys belong to the video, the sound or the text when one of those has the keyboard.
          if ((event.target as HTMLElement).closest('video, audio, pre, iframe, input')) return;
          if (event.key === 'ArrowRight') show(1);
          else if (event.key === 'ArrowLeft') show(-1);
          else if (event.key === ' ' && event.target === event.currentTarget) onClose();
          else return;
          event.preventDefault();
        }}
        tabIndex={-1}
        ref={inside}
      >
        <div className="show"><Content key={`${file.path} ${file.sha}`} creds={creds} file={file} /></div>
        <div className="full-side">
          <div className="full-bar">
            <button type="button" className="round well" aria-label="Previous file" disabled={at <= 0} onClick={() => show(-1)}><Icon name="left" /></button>
            <button type="button" className="round well" aria-label="Next file" disabled={at === -1 || at >= files.length - 1} onClick={() => show(1)}><Icon name="right" /></button>
            <button type="button" className="round well end" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
          </div>
          <h2>{file.name}</h2>
          <p>{formatSize(file.size)}{file.folder ? `, in ${file.folder}` : ''}</p>
          <LinkControls bucket={creds} file={file} isPrivate={isPrivate} />
          <button type="button" className="pill well wide" onClick={onDownload}><Icon name="download" />Download</button>
        </div>
      </div>
    </Dialog>
  );
}
