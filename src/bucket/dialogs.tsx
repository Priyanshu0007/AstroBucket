import { useState } from 'react';
import type { FormEvent } from 'react';
import { nameProblem } from '../data/files';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';

interface NameDialogProps {
  title: string;
  action: string;
  start?: string;
  /** Says why a name can't be used here, such as one that is taken. */
  check?: (name: string) => string | null;
  onDone: (name: string) => void;
  onClose: () => void;
}

export function NameDialog({ title, action, start = '', check, onDone, onClose }: NameDialogProps) {
  const [name, setName] = useState(start);
  const [tried, setTried] = useState(false);
  const problem = nameProblem(name) ?? check?.(name.trim()) ?? null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problem) return;
    onDone(name.trim());
    onClose();
  };
  return (
    <Dialog label={title} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{title}</h2>
        <input className="field" aria-label="Name" value={name} autoFocus onChange={(event) => setName(event.target.value)} aria-invalid={tried && Boolean(problem)} />
        {problem && (tried || name) && <p role="alert">{problem}</p>}
        <div className="ends">
          <button type="button" className="pill bare" onClick={onClose}>Cancel</button>
          <button type="submit" className="pill ink">{action}</button>
        </div>
      </form>
    </Dialog>
  );
}

interface MoveDialogProps {
  title: string;
  folders: string[];
  /** Where the things are now, so it isn't offered. */
  from: string;
  onMove: (folder: string) => void;
  onClose: () => void;
}

export function MoveDialog({ title, folders, from, onMove, onClose }: MoveDialogProps) {
  const [name, setName] = useState('');
  const clean = name.trim().replace(/^\/+|\/+$/g, '');
  const problem = clean ? (clean.split('/').map(nameProblem).find(Boolean) ?? null) : null;
  const matches = folders.filter((folder) => folder !== from && folder.toLowerCase().includes(clean.toLowerCase()));
  const choose = (folder: string) => {
    onMove(folder);
    onClose();
  };
  return (
    <Dialog label={title} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (clean && !problem) choose(clean);
        }}
      >
        <h2>{title}</h2>
        <input className="field" aria-label="Find a folder, or name a new one" placeholder="Find a folder, or name a new one" value={name} autoFocus onChange={(event) => setName(event.target.value)} />
        {problem && <p role="alert">{problem}</p>}
        <div className="choices">
          {from && !clean && <button type="button" className="row" onClick={() => choose('')}><Icon name="logo" />Top of the bucket</button>}
          {matches.map((folder) => <button key={folder} type="button" className="row" onClick={() => choose(folder)}><Icon name="folder" /><span className="cut">{folder}</span></button>)}
          {clean && !problem && !folders.includes(clean) && <button type="submit" className="row"><Icon name="plus" /><span className="cut">New folder “{clean}”</span></button>}
        </div>
        <div className="ends"><button type="button" className="pill bare" onClick={onClose}>Cancel</button></div>
      </form>
    </Dialog>
  );
}

interface SureDialogProps {
  title: string;
  text: string;
  action: string;
  onDone: () => void;
  onClose: () => void;
}

export function SureDialog({ title, text, action, onDone, onClose }: SureDialogProps) {
  return (
    <Dialog label={title} onClose={onClose}>
      <div className="stack">
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="ends">
          <button type="button" className="pill bare" onClick={onClose}>Cancel</button>
          <button type="button" className="pill ink" autoFocus onClick={() => { onDone(); onClose(); }}>{action}</button>
        </div>
      </div>
    </Dialog>
  );
}
