import { useRef, useState } from 'react';
import type { GithubCredentials } from '../api/types';
import { nameOf } from '../data/files';
import type { BucketFile } from '../data/files';
import { count, formatSize } from '../data/format';
import { kindOf } from '../data/kinds';
import { linkFor } from '../data/links';
import { usePrefs } from '../data/prefs';
import { Icon } from '../ui/Icon';
import { useCopy } from '../ui/hooks';
import { Picture } from '../ui/Picture';
import { fromInput } from './picked';
import type { Picked } from './picked';
import type { Item } from './plan';
import { canShrink } from './shrink';
import type { Uploads } from './useUploads';

const asFile = (item: Item): BucketFile => ({ path: item.path, name: nameOf(item.path), folder: '', sha: item.sha ?? item.id, size: item.file.size, kind: kindOf(item.path) });

function Row({ creds, item, uploads, asking }: { creds: GithubCredentials; item: Item; uploads: Uploads; asking: boolean }) {
  const state = uploads.links[item.id];
  return (
    <li className="tray-row">
      <span className="tray-picture"><Picture creds={creds} file={{ path: item.path, kind: kindOf(item.path), sha: item.id, size: 0 }} /></span>
      <div>
        <div className="cut">{nameOf(item.path)}</div>
        {item.status === 'uploading' && <div className="bar" role="progressbar" aria-label={`Adding ${nameOf(item.path)}`} aria-valuenow={item.progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${item.progress}%` }} /></div>}
        {item.status === 'waiting' && !item.question && <small>Waiting</small>}
        {item.status === 'failed' && <small className="wrong">{item.error}</small>}
        {asking && item.status === 'saved' && state === 'waiting' && <small>Saved. The link is still on its way.</small>}
        {asking && item.status === 'saved' && state === 'refused' && <small>Saved, but jsDelivr won't serve it. The file or the bucket is too big.</small>}
      </div>
      {item.status === 'saved' && state === 'live' && <Icon name="check" />}
    </li>
  );
}

function Question({ item, more, uploads }: { item: Item; more: Item[]; uploads: Uploads }) {
  const name = nameOf(item.path);
  const all = [item, ...more].map(({ id }) => id);
  if (item.question === 'exists') {
    return (
      <div className="say">
        <b>{name} is already there.</b>{more.length ? ` So ${more.length === 1 ? 'is 1 other' : `are ${more.length} others`}.` : ''} Replacing keeps the old one in its history.
        <div className="do">
          <button type="button" onClick={() => uploads.answer(all, 'replace')}>Replace</button>
          <button type="button" onClick={() => uploads.answer(all, 'keep-both')}>Keep both</button>
          <button type="button" onClick={() => uploads.leaveOut(all)}>Leave out</button>
        </div>
      </div>
    );
  }
  if (item.question === 'too-big') {
    return (
      <div className="say">
        <b>{name} is {formatSize(item.file.size)}.</b> GitHub can't store files over 100 MB, so it can't be added.
        <div className="do"><button type="button" onClick={() => uploads.leaveOut([item.id])}>Leave it out</button></div>
      </div>
    );
  }
  return (
    <div className="say">
      <b>{name} is {formatSize(item.file.size)}.</b> Links only work up to 20 MB, so this one is on hold.
      <div className="do">
        <button type="button" onClick={() => uploads.leaveOut([item.id])}>Leave it out</button>
        {canShrink(item.file) && <button type="button" onClick={() => uploads.makeSmaller(item.id)}>Make it smaller</button>}
        <button type="button" onClick={() => uploads.answer([item.id], 'add-anyway')}>Add anyway</button>
      </div>
    </div>
  );
}

interface UploadTrayProps {
  creds: GithubCredentials;
  uploads: Uploads;
  isPrivate: boolean;
  folder: string;
  folders: string[];
  onClose: () => void;
  onAdd: (picked: Picked[], folder: string) => void;
}

/** Grows out of the Upload button: where to add, then progress, then the links. */
export function UploadTray({ creds, uploads, isPrivate, folder, folders, onClose, onAdd }: UploadTrayProps) {
  const [into, setInto] = useState(folder);
  const { format } = usePrefs();
  const { copied, copy } = useCopy();
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const { items } = uploads;

  if (!items.length) {
    const take = (event: React.ChangeEvent<HTMLInputElement>) => {
      const picked = fromInput(event.target.files!);
      event.target.value = '';
      onAdd(picked, into);
    };
    return (
      <section className="tray coral" aria-label="Add files">
        <header><h2>Add files</h2><button type="button" className="round bare-round" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
        <p>Or drop or paste them anywhere in the window.</p>
        <label className="label into">
          Add to
          <select value={into} onChange={(event) => setInto(event.target.value)}>
            <option value="">Top of the bucket</option>
            {folders.map((each) => <option key={each} value={each}>{each}</option>)}
          </select>
        </label>
        <input ref={filesInput} type="file" multiple hidden onChange={take} data-files />
        <input ref={folderInput} type="file" multiple hidden onChange={take} {...{ webkitdirectory: '' }} />
        <button type="button" className="pill dark wide" autoFocus onClick={() => filesInput.current!.click()}>Choose files</button>
        <button type="button" className="pill bare wide" onClick={() => folderInput.current!.click()}>Choose a folder</button>
      </section>
    );
  }

  const saved = items.filter((item) => item.status === 'saved');
  const failed = items.filter((item) => item.status === 'failed');
  const questions = items.filter((item) => item.question);
  const first = questions[0];
  const going = items.length - failed.length - questions.length;
  const live = saved.filter((item) => uploads.links[item.id] === 'live').length;
  const checking = saved.some((item) => !uploads.links[item.id]) && !isPrivate;
  const finished = !uploads.busy && !first && !failed.length;

  const title = uploads.busy
    ? `Adding ${Math.min(saved.length + 1, going)} of ${going}`
    : first
      ? questions.length === 1 ? 'One thing to check' : `${questions.length} things to check`
      : failed.length
        ? `${count(failed.length, "file wasn't", "files weren't")} added`
        : isPrivate
          ? `${count(saved.length, 'file')} saved`
          : checking
            ? 'Checking the links'
            : live === saved.length
              ? `${count(saved.length, 'file is', 'files are')} live`
              : `${count(saved.length, 'file')} saved`;

  // Whatever needs an answer or went wrong comes first, and a long list stays short.
  const shown = [...failed, ...items.filter((item) => item.status === 'uploading' || (item.status === 'waiting' && !item.question)), ...saved].slice(0, 40);

  return (
    <section className={`tray ${finished ? 'mint' : ''}`} aria-label="Adding files">
      <header>
        <h2 role="status">{title}</h2>
        {!uploads.busy && <button type="button" className="round bare-round" aria-label="Close" onClick={() => { uploads.dismiss(); onClose(); }}><Icon name="close" /></button>}
      </header>
      {uploads.notice && <p className="say">{uploads.notice}</p>}
      <ul>{shown.map((item) => <Row key={item.id} creds={creds} item={item} uploads={uploads} asking={!isPrivate} />)}</ul>
      {items.length - questions.length > shown.length && <p>and {items.length - questions.length - shown.length} more</p>}
      {first && <Question item={first} more={first.question === 'exists' ? questions.slice(1).filter((item) => item.question === 'exists') : []} uploads={uploads} />}
      {failed.length > 0 && !uploads.busy && <button type="button" className="pill ink wide" onClick={() => uploads.tryAgain(failed.map(({ id }) => id))}>Try again</button>}
      {finished && (
        <>
          {!isPrivate && (
            <button type="button" className={`pill ink wide ${copied ? 'copied' : ''}`} onClick={() => copy(saved.map((item) => linkFor(creds, asFile(item), format)).join('\n'))}>
              <Icon name="star" className="star" />{copied ? 'Copied' : saved.length === 1 ? 'Copy link' : `Copy ${saved.length} links`}
            </button>
          )}
          {uploads.commits.length > 0 && <button type="button" className="pill well wide" onClick={() => { uploads.undo(); onClose(); }}><Icon name="undo" />Undo</button>}
        </>
      )}
    </section>
  );
}
