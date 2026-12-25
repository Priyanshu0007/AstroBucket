import { useState } from 'react';
import type { FormEvent } from 'react';
import type { GithubCredentials } from '../api/types';
import { nameProblem } from '../data/files';
import type { BucketFile } from '../data/files';
import { formatSize } from '../data/format';
import { canEdit, extensionOf } from '../data/kinds';
import { useThumb } from '../data/thumbnails';
import type { BucketActions } from '../data/useBucket';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { Picture } from '../ui/Picture';
import { LinkControls } from './LinkControls';
import { Versions } from './Versions';

interface FileCardProps {
  creds: GithubCredentials;
  file: BucketFile;
  isPrivate: boolean;
  readOnly: boolean;
  actions: BucketActions;
  onRename: (file: BucketFile, name: string) => void;
  onPreview: () => void;
  onEdit: () => void;
  onMove: () => void;
  onDownload: () => void;
  onDelete: () => void;
  /** On a phone the card fills the screen, and this goes back to the files. */
  onBack?: () => void;
}

export const Do = ({ icon, label, ...rest }: { icon: IconName; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...rest}><span><Icon name={icon} /></span>{label}</button>
);

function Name({ file, readOnly, onRename }: Pick<FileCardProps, 'file' | 'readOnly' | 'onRename'>) {
  const [draft, setDraft] = useState<string | null>(null);
  const problem = draft === null ? null : nameProblem(draft);

  if (draft === null) {
    return (
      <h2>
        <button type="button" className="rename" disabled={readOnly} aria-label={`Rename ${file.name}`} onClick={() => setDraft(file.name)}>
          {file.name}
          {!readOnly && <Icon name="pen" />}
        </button>
      </h2>
    );
  }
  const finish = (event: FormEvent) => {
    event.preventDefault();
    if (problem) return;
    setDraft(null);
    if (draft.trim() !== file.name) onRename(file, draft.trim());
  };
  return (
    <form className="rename-form" onSubmit={finish}>
      <input
        className="field"
        aria-label="New name"
        aria-invalid={Boolean(problem)}
        value={draft}
        autoFocus
        // Selects the name without its ending, which people rarely want to change.
        onFocus={(event) => event.target.setSelectionRange(0, file.name.length - (extensionOf(file.name) ? extensionOf(file.name).length + 1 : 0) || file.name.length)}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setDraft(null);
        }}
      />
      {problem && <p role="alert">{problem}</p>}
      <div>
        <button type="submit" className="pill ink" disabled={Boolean(problem)}>Rename</button>
        <button type="button" className="pill bare" onClick={() => setDraft(null)}>Cancel</button>
      </div>
    </form>
  );
}

export function FileCard({ creds, file, isPrivate, readOnly, actions, onRename, onPreview, onEdit, onMove, onDownload, onDelete, onBack }: FileCardProps) {
  const thumb = useThumb(creds, file);
  return (
    <section className="card" aria-label="Selected file">
      {onBack && (
        <div className="card-bar">
          <button type="button" className="round well" aria-label="Back to files" onClick={onBack}><Icon name="left" /></button>
        </div>
      )}
      <button type="button" className="preview" aria-label={`Open ${file.name}`} onClick={onPreview}><Picture creds={creds} file={file} /></button>
      <Name key={file.path} file={file} readOnly={readOnly} onRename={onRename} />
      <p>{formatSize(file.size)}{thumb && thumb.width > 0 ? `, ${thumb.width} × ${thumb.height}` : ''}{file.folder ? `, in ${file.folder}` : ''}</p>
      <LinkControls bucket={creds} file={file} isPrivate={isPrivate} />
      <div className="does">
        {canEdit(file.path) && !readOnly && <Do icon="crop" label="Edit" onClick={onEdit} />}
        {!readOnly && <Do icon="move" label="Move" onClick={onMove} />}
        <Do icon="download" label="Download" onClick={onDownload} />
        {!readOnly && <Do icon="bin" label="Delete" onClick={onDelete} />}
      </div>
      <Versions creds={creds} file={file} isPrivate={isPrivate} actions={actions} />
    </section>
  );
}
