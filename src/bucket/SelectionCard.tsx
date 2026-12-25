import type { GithubCredentials } from '../api/types';
import type { BucketFile } from '../data/files';
import { count, formatSize } from '../data/format';
import { linkFor, linkNote } from '../data/links';
import { usePrefs } from '../data/prefs';
import { Icon } from '../ui/Icon';
import { useCopy } from '../ui/hooks';
import { Picture } from '../ui/Picture';
import { Do } from './FileCard';
import { FormatPicker } from './LinkControls';

interface SelectionCardProps {
  creds: GithubCredentials;
  files: BucketFile[];
  isPrivate: boolean;
  readOnly: boolean;
  onMove: () => void;
  onZip: () => void;
  onDelete: () => void;
  onClear: () => void;
}

export function SelectionCard({ creds, files, isPrivate, readOnly, onMove, onZip, onDelete, onClear }: SelectionCardProps) {
  const { format } = usePrefs();
  const { copied, copy } = useCopy();
  const working = files.filter((file) => !linkNote(file, isPrivate)?.broken);
  const left = files.length - working.length;

  return (
    <section className="card" aria-label="Selected files">
      <div className="stack-of" aria-hidden="true">
        {files.slice(-3).map((file) => <div key={file.path} className="preview"><Picture creds={creds} file={file} /></div>)}
      </div>
      <h2 aria-live="polite">{count(files.length, 'file')}</h2>
      <p>{formatSize(files.reduce((total, file) => total + file.size, 0))} together</p>
      <FormatPicker />
      <button type="button" className={`pill ink copy ${copied ? 'copied' : ''}`} disabled={!working.length} data-copy onClick={() => copy(working.map((file) => linkFor(creds, file, format)).join('\n'))}>
        <Icon name="star" className="star" />
        <span>{copied ? 'Copied' : `Copy ${count(working.length, 'link')}`}</span>
      </button>
      {left > 0 && <p className="say">{isPrivate ? "Private, so links won't work" : `${count(left, 'file')} over 20 MB left out, because the link won't work.`}</p>}
      <div className="does">
        {!readOnly && <Do icon="move" label="Move" onClick={onMove} />}
        <Do icon="zip" label="ZIP" onClick={onZip} />
        {!readOnly && <Do icon="bin" label="Delete" onClick={onDelete} />}
      </div>
      <button type="button" className="pill well wide clear" onClick={onClear}>Clear selection</button>
    </section>
  );
}
