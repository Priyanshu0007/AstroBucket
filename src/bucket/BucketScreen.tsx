import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { moveChanges, removeChanges } from '../api/changes';
import type { BucketItem } from '../api/changes';
import { createBlob, ensureBranch } from '../api/commit';
import { describeError } from '../api/errors';
import { commitMessage } from '../api/messages';
import type { GithubCredentials } from '../api/types';
import { KEEP, filesInView, folderOf, joinPath, kindTotals, nameOf, sortFiles } from '../data/files';
import type { BucketFile } from '../data/files';
import { count } from '../data/format';
import { linkFor, linkNote } from '../data/links';
import { tell, tellProblem } from '../data/notice';
import { usePrefs } from '../data/prefs';
import type { Session } from '../data/session';
import { rememberBucket } from '../data/session';
import { readSaved, save } from '../data/store';
import { useBucket, useBucketActions, useRepo } from '../data/useBucket';
import { TOP, back, close, go, hrefFor, parseRoute } from '../routes';
import type { Place, Route } from '../routes';
import { Icon } from '../ui/Icon';
import { useIsPhone, useOnline } from '../ui/hooks';
import { NoticeTray } from '../ui/NoticeTray';
import { DropLayer } from '../upload/DropLayer';
import type { Picked } from '../upload/picked';
import { UploadTray } from '../upload/UploadTray';
import { useUploads } from '../upload/useUploads';
import { BucketMenu } from './BucketMenu';
import { downloadFile, downloadZip } from './download';
import { MoveDialog, NameDialog, SureDialog } from './dialogs';
import { FileCard } from './FileCard';
import { DRAG_TYPE, FileGrid } from './FileGrid';
import { FolderPills } from './FolderPills';
import { KindBlocks, UsageLine } from './KindBlocks';
import { SelectionCard } from './SelectionCard';
import { stepFrom } from './window';
import '../styles/bucket.css';

const Preview = lazy(() => import('../preview/Preview'));
const History = lazy(() => import('../history/History'));
const Editor = lazy(() => import('../editor/Editor'));

/** Deleting more than this asks first. Anything less has Undo. */
const MANY = 20;

type Asking =
  | { what: 'new-folder' }
  | { what: 'rename-folder' }
  | { what: 'move-folder' }
  | { what: 'move'; files: BucketFile[] }
  | { what: 'delete'; items: BucketItem[]; total: number; name: string }
  | null;

type BucketRoute = Extract<Route, { page: 'bucket' }>;
type HistoryRoute = Extract<Route, { page: 'history' }>;

const nameList = (files: BucketFile[]) => (files.length === 1 ? files[0].name : count(files.length, 'file'));

/** History opens inside this screen, so uploads and the file on the card carry on beside it. */
export default function BucketScreen({ session, route: address }: { session: Session; route: BucketRoute | HistoryRoute }) {
  const history = address.page === 'history';
  const route = useMemo<BucketRoute>(() => (address.page === 'history' ? { page: 'bucket', bucket: address.bucket, ...TOP } : address), [address]);
  const { owner, repo: repoName, branch } = route.bucket;
  const creds = useMemo<GithubCredentials>(() => ({ token: session.token, owner, repo: repoName, branch }), [session.token, owner, repoName, branch]);
  const { folder, kind, file: wantedFile, open } = route;
  const data = useBucket(creds, folder);
  const repo = useRepo(creds);
  const isPrivate = repo?.private ?? false;
  const online = useOnline();
  const readOnly = repo?.permissions?.push === false || !online;
  const actions = useBucketActions(creds);
  const { layout, sort } = usePrefs();
  const phone = useIsPhone();

  const [search, setSearch] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ paths: Set<string>; from: string | null }>({ paths: new Set(), from: null });
  const [asking, setAsking] = useState<Asking>(null);
  const [trayOpen, setTrayOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const shape = useRef({ columns: 1, rowHeight: 48 });
  const searchBox = useRef<HTMLInputElement>(null);

  const place = useCallback((change: Partial<Place>, options?: { replace?: boolean }) => go({ ...route, ...change }, options), [route]);

  useEffect(() => {
    if (owner === session.owner) rememberBucket(owner, { repo: repoName, branch });
    document.title = `${repoName} on AstroBucket`;
  }, [owner, session.owner, repoName, branch]);

  // ---- which files are showing, and which one is on the card
  const shown = useMemo(() => sortFiles(filesInView(data.files, { folder, kind, search: search ?? '' }), layout === 'list' ? sort : 'name'), [data.files, folder, kind, search, layout, sort]);
  const totals = useMemo(() => kindTotals(data.files), [data.files]);
  const byPath = useMemo(() => new Map(data.files.map((file) => [file.path, file])), [data.files]);
  const lastKey = `astrobucket-last-file/${owner}/${repoName}@${branch}`;
  const lastFile = useMemo(() => readSaved<string>(lastKey), [lastKey]);
  const current = byPath.get(wantedFile ?? '') ?? (wantedFile ? undefined : byPath.get(lastFile ?? '')) ?? shown[0] ?? data.files[0] ?? null;
  const ticked = useMemo(() => data.files.filter((file) => picked.paths.has(file.path)), [data.files, picked]);
  const tickedPaths = useMemo(() => new Set(ticked.map((file) => file.path)), [ticked]);
  const several = ticked.length > 1;
  const clearPicked = useCallback(() => setPicked({ paths: new Set(), from: null }), []);

  useEffect(() => {
    if (wantedFile) save(lastKey, wantedFile);
  }, [wantedFile, lastKey]);

  const showFile = useCallback(
    (path: string, change: Partial<Place> = {}) => {
      clearPicked();
      go({ ...route, file: path, ...change }, { replace: !change.open });
    },
    [route, clearPicked],
  );

  const tick = useCallback(
    (file: BucketFile) => {
      setPicked(({ paths, from }) => {
        const next = new Set(paths);
        // The file already on the card counts as the first of the group.
        if (!next.size && current && !phone && current.path !== file.path) next.add(current.path);
        if (next.has(file.path)) next.delete(file.path);
        else next.add(file.path);
        return { paths: next, from: next.size ? file.path : from };
      });
    },
    [current, phone],
  );

  const pick = useCallback(
    (file: BucketFile, event: MouseEvent) => {
      if (event.shiftKey) {
        const start = shown.findIndex((each) => each.path === (picked.from ?? current?.path));
        const end = shown.findIndex((each) => each.path === file.path);
        const [low, high] = start < 0 ? [end, end] : [Math.min(start, end), Math.max(start, end)];
        setPicked({ paths: new Set(shown.slice(low, high + 1).map((each) => each.path)), from: shown[start < 0 ? end : start].path });
      } else if (event.metaKey || event.ctrlKey) tick(file);
      else showFile(file.path, phone ? { open: 'card' } : {});
    },
    [shown, picked.from, current, tick, showFile, phone],
  );

  // ---- changes, each one commit
  const deleteItems = (items: BucketItem[], total: number, name: string) => {
    if (total > MANY) return setAsking({ what: 'delete', items, total, name });
    return doDelete(items, name);
  };
  const doDelete = (items: BucketItem[], name: string) => {
    const gone = new Set(removeChanges(data.items, items).map((change) => change.path));
    const at = shown.findIndex((file) => gone.has(file.path));
    const next = shown.slice(at).find((file) => !gone.has(file.path)) ?? shown.slice(0, Math.max(0, at)).findLast((file) => !gone.has(file.path));
    if (phone && open === 'card') close({ ...route, open: null, file: null });
    else if (current && gone.has(current.path)) place({ file: next?.path ?? null }, { replace: true });
    clearPicked();
    const before = window.location.hash;
    void actions.change({ changes: removeChanges(data.items, items), message: commitMessage('delete', `Delete ${name}`) }, `Deleted ${name}`).then((saved) => {
      // It's still there, so go back to it, unless someone has moved on.
      if (!saved && !phone && window.location.hash === before) go(route, { replace: true });
    });
  };
  const deleteFiles = (files: BucketFile[]) => void deleteItems(files.map(({ path, sha }) => ({ path, sha, type: 'file' })), files.length, nameList(files));

  const move = (from: BucketItem[], target: (path: string) => string, action: 'move' | 'rename', did: string, done: string) => {
    const going = from.filter((item) => target(item.path) !== item.path);
    if (!going.length) return false;
    const folders = new Set(data.folders);
    const taken = going.map((item) => target(item.path)).find((path) => byPath.has(path) || folders.has(path));
    if (taken) {
      tellProblem(`${taken} already exists, so nothing was moved.`);
      return false;
    }
    try {
      const changes = going.flatMap((item) => moveChanges(data.items, item, target(item.path)));
      void actions.change({ changes, message: commitMessage(action, did) }, done);
      clearPicked();
      const renamed = changes.find((change) => change.blobSha && current && going.some((item) => change.path === target(item.path) + current.path.slice(item.path.length) && current.path.startsWith(item.path)));
      if (renamed) place({ file: renamed.path }, { replace: true });
      return true;
    } catch (error) {
      tellProblem(describeError(error));
      return false;
    }
  };
  const asItems = (files: BucketFile[]): BucketItem[] => files.map(({ path, sha }) => ({ path, sha, type: 'file' }));
  const moveFiles = (files: BucketFile[], to: string) =>
    move(asItems(files), (path) => joinPath(to, nameOf(path)), 'move', `Move ${nameList(files)} to ${to || 'the top'}`, `Moved ${nameList(files)} to ${to || 'the top'}`);
  const rename = (file: BucketFile, name: string) =>
    move(asItems([file]), () => joinPath(file.folder, name), 'rename', `Rename ${file.name} to ${name}`, `Renamed ${file.name} to ${name}`);
  const changeFolder = (to: string, action: 'move' | 'rename') => {
    const what = `${nameOf(folder)} to ${action === 'rename' ? nameOf(to) : folderOf(to) || 'the top'}`;
    const [verb, did] = action === 'rename' ? ['Rename', 'Renamed'] : ['Move', 'Moved'];
    if (move([{ path: folder, sha: '', type: 'dir' }], () => to, action, `${verb} ${what}`, `${did} ${what}`)) go({ ...route, folder: to, file: null }, { replace: true });
  };
  const newFolder = async (name: string) => {
    const path = joinPath(folder, name);
    try {
      await ensureBranch(creds);
      const blobSha = await createBlob(creds, '');
      const result = await actions.change({ changes: [{ path: joinPath(path, KEEP), blobSha, expected: null }], message: commitMessage('folder', `Create folder ${name}`), sizes: new Map([[blobSha, 0]]) }, `Created folder ${name}`);
      if (result) place({ folder: path, kind: null });
    } catch (error) {
      tellProblem(`The folder wasn't created. ${describeError(error)}`);
    }
  };

  const download = async (file: BucketFile) => {
    tell({ tone: 'done', text: `Getting ${file.name}` });
    try {
      await downloadFile(creds, file);
      tell({ tone: 'done', text: `Downloaded ${file.name}` });
    } catch (error) {
      tellProblem(`${file.name} wasn't downloaded. ${describeError(error)}`);
    }
  };
  const zip = async (files: BucketFile[], name: string) => {
    if (!files.length) return tellProblem('There are no files here to download.');
    const progress = (done: number) => tell({ tone: 'done', text: `Getting ${done} of ${count(files.length, 'file')}` });
    progress(0);
    try {
      const { missing } = await downloadZip(creds, files, name, progress);
      if (!missing.length) tell({ tone: 'done', text: `Downloaded ${count(files.length, 'file')} in ${name}.zip` });
      else if (missing.length === files.length) tellProblem("GitHub didn't send any of these files. Try again in a moment.");
      else tellProblem(`${name}.zip is missing ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}. GitHub didn't send ${missing.length === 1 ? 'it' : 'them'}.`);
    } catch (error) {
      tellProblem(`The ZIP wasn't made. ${describeError(error)}`);
    }
  };

  // ---- adding files
  // Someone may have moved on while files were uploading, so this reads where they are now.
  const onSaved = useCallback(
    ([first]: string[]) => {
      const now = parseRoute(window.location.hash);
      if (now.page === 'bucket' && !now.open && now.bucket.repo === repoName && first) go({ ...now, file: first }, { replace: true });
    },
    [repoName],
  );
  const uploads = useUploads({ creds, files: data.files, isPrivate, actions, onSaved });
  const { add } = uploads;
  const addFiles = useCallback(
    (files: Picked[], into: string) => {
      if (!files.length) return;
      setTrayOpen(true);
      add(files, into);
    },
    [add],
  );
  const showTray = trayOpen || uploads.items.length > 0;

  useEffect(() => {
    if (!uploads.busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploads.busy]);

  // ---- dragging files onto a folder
  const dragged = useRef<BucketFile[]>([]);
  const startDrag = useCallback(
    (file: BucketFile, transfer: DataTransfer) => {
      dragged.current = tickedPaths.has(file.path) ? ticked : [file];
      transfer.setData(DRAG_TYPE, '');
      transfer.setData('text/uri-list', linkFor(creds, file, 'Link'));
      transfer.setData('text/plain', linkFor(creds, file, 'Link'));
      transfer.effectAllowed = 'copyMove';
    },
    [ticked, tickedPaths, creds],
  );

  const openSearch = () => {
    // Drawn at once, so letters typed straight after "/" land in the box.
    flushSync(() => setSearch((now) => now ?? ''));
    searchBox.current?.focus();
  };

  // ---- keyboard
  const step = (key: string, extend: boolean) => {
    if (!shown.length) return;
    const from = shown.findIndex((file) => file.path === current?.path);
    const index = stepFrom(Math.max(0, from), key, shape.current.columns, shown.length);
    const next = shown[index];
    if (extend) {
      setPicked(({ paths }) => ({ paths: new Set([...paths, ...(current ? [current.path] : []), next.path]), from: next.path }));
      go({ ...route, file: next.path }, { replace: true });
    } else showFile(next.path);
    const element = scroller.current;
    if (element) {
      const { columns, rowHeight } = shape.current;
      const top = Math.floor(index / columns) * rowHeight;
      if (top < element.scrollTop) element.scrollTop = top;
      else if (top + rowHeight > element.scrollTop + element.clientHeight) element.scrollTop = top + rowHeight - element.clientHeight;
    }
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-path="${CSS.escape(next.path)}"]`)?.focus({ preventScroll: true }));
  };
  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || history || open === 'preview' || open === 'edit' || asking || document.querySelector('dialog[open]')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    const command = event.metaKey || event.ctrlKey;
    const onFiles = target === document.body || Boolean(target.closest('.files'));
    const chosen = several ? ticked : current ? [current] : [];

    if (command && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      const undo = document.querySelector<HTMLButtonElement>('.notice-do');
      if (undo?.textContent !== 'Undo') return;
      event.preventDefault();
      undo.click();
    } else if (command && event.key.toLowerCase() === 'c') {
      if (window.getSelection()?.toString()) return;
      event.preventDefault();
      document.querySelector<HTMLButtonElement>('[data-copy]')?.click();
    } else if (command && event.key.toLowerCase() === 'a' && onFiles) {
      event.preventDefault();
      setPicked({ paths: new Set(shown.map((file) => file.path)), from: null });
    } else if (command) return;
    else if (event.key === '/') {
      event.preventDefault();
      openSearch();
    } else if (event.key === 'Escape') {
      if (picked.paths.size) clearPicked();
      else if (search !== null) setSearch(null);
    } else if (!onFiles || !chosen.length) return;
    else if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      step(event.key, event.shiftKey);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!chosen.some((file) => linkNote(file, isPrivate)?.broken)) document.querySelector<HTMLButtonElement>('[data-copy]')?.click();
    } else if (event.key === ' ') {
      event.preventDefault();
      if (current) showFile(current.path, { open: 'preview' });
    } else if (event.key === 'Delete' && !readOnly) deleteFiles(chosen);
  };
  const latestKey = useRef(onKey);
  useEffect(() => {
    latestKey.current = onKey;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latestKey.current(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  // The big blocks fold away once the files scroll, and come back only at the very top, so they never flicker.
  const onScroll = () => {
    const element = scroller.current!;
    const room = element.scrollHeight - element.clientHeight;
    setScrolled((now) => (now ? element.scrollTop > 2 : element.scrollTop > 24 && room > 160));
  };
  const compact = layout === 'list' || scrolled || search !== null;

  const openFolder = (path: string) => {
    clearPicked();
    scroller.current?.scrollTo({ top: 0 });
    setScrolled(false);
    place({ folder: path, kind: null });
  };

  // On a phone, the card is what a preview or the editor was opened from.
  const under = phone ? 'card' : null;
  const empty = !data.loading && !data.error && data.files.length === 0;
  const card = several ? (
    <SelectionCard
      creds={creds} files={ticked} isPrivate={isPrivate} readOnly={readOnly} onClear={clearPicked}
      onMove={() => setAsking({ what: 'move', files: ticked })} onZip={() => void zip(ticked, repoName)} onDelete={() => deleteFiles(ticked)}
    />
  ) : current ? (
    <FileCard
      creds={creds} file={current} isPrivate={isPrivate} readOnly={readOnly} actions={actions}
      onRename={rename}
      onPreview={() => showFile(current.path, { open: 'preview' })}
      onEdit={() => showFile(current.path, { open: 'edit' })}
      onMove={() => setAsking({ what: 'move', files: [current] })}
      onDownload={() => void download(current)}
      onDelete={() => deleteFiles([current])}
      onBack={phone ? () => close({ ...route, open: null }) : undefined}
    />
  ) : null;

  const uploadButton = (
    <button type="button" className="pill coral upload" disabled={readOnly || Boolean(data.error)} onClick={() => setTrayOpen(true)}>Upload</button>
  );

  return (
    <div className={`bucket ${compact ? 'compact' : ''}`}>
      {!phone && (
        <aside className="side">
          {card ?? (empty ? (
            <section className="card first">
              <Icon name="logo" />
              <h2>Add your first file</h2>
              <p>Drop it here, paste it, or choose it. Its link will be right here.</p>
              <button type="button" className="pill dark wide" disabled={readOnly} onClick={() => setTrayOpen(true)}>Choose a file</button>
            </section>
          ) : (
            <section className="card" aria-busy={data.loading}>{data.loading && <div className="waiting"><Icon name="star" />Opening {repoName}</div>}</section>
          ))}
        </aside>
      )}

      <main className="main">
        {!history && <h1 className="hidden">{repoName}</h1>}
        <header className="bar-top">
          {phone && several ? null : <BucketMenu creds={creds} />}
          {search !== null ? (
            <div className="search">
              <Icon name="find" />
              <input
                ref={searchBox}
                type="text"
                enterKeyHint="search"
                aria-label={folder ? `Search in ${folder}` : 'Search every folder'}
                placeholder={folder ? `Search in ${nameOf(folder)}` : 'Search every folder'}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSearch(null);
                  if (event.key === 'ArrowDown' || event.key === 'Enter') {
                    event.preventDefault();
                    document.querySelector<HTMLElement>('.file-main[tabindex="0"]')?.focus();
                    if (shown[0] && !shown.some((file) => file.path === current?.path)) showFile(shown[0].path);
                  }
                }}
              />
              <button type="button" aria-label="Close search" onClick={() => setSearch(null)}><Icon name="close" /></button>
            </div>
          ) : (
            <button type="button" className="round" aria-label="Search" title="Search  /" onClick={openSearch}><Icon name="find" /></button>
          )}
          <a className="round" aria-label="History" aria-current={history ? 'page' : undefined} title="History" href={hrefFor({ page: 'history', bucket: route.bucket })}><Icon name="clock" /></a>
          {!phone && uploadButton}
        </header>

        {!online && <p className="say">You're offline. Changes are paused.</p>}
        {online && repo?.permissions?.push === false && <p className="say">You can look at this bucket, but your sign-in can't change it.</p>}
        {data.error && data.files.length > 0 && online && <p className="say">This list may be out of date. {data.error}</p>}

        {history ? (
          <Suspense fallback={<div className="waiting"><Icon name="star" />Opening the history</div>}>
            <History creds={creds} version={data.commitSha} readOnly={readOnly} actions={actions} onClose={() => back(route)} />
          </Suspense>
        ) : (
        <>
        {totals.length > 0 && <KindBlocks totals={totals} size={data.size} selected={kind} onSelect={(next) => { clearPicked(); place({ kind: next }); }} />}
        {data.files.length > 0 && <UsageLine size={data.size} truncated={data.truncated} />}
        {(data.files.length > 0 || data.folders.length > 0) && (
          <FolderPills
            folders={data.folders} folder={folder} onOpen={openFolder}
            onNew={() => setAsking({ what: 'new-folder' })}
            onDropFiles={(to) => moveFiles(dragged.current, to)}
            onRename={() => setAsking({ what: 'rename-folder' })}
            onMove={() => setAsking({ what: 'move-folder' })}
            onZip={() => void zip(data.files.filter((file) => `${file.folder}/`.startsWith(`${folder}/`)), nameOf(folder))}
            onDelete={() => {
              const inside = data.files.filter((file) => `${file.folder}/`.startsWith(`${folder}/`));
              void deleteItems([{ path: folder, sha: '', type: 'dir' }], inside.length, nameOf(folder));
              if (inside.length <= MANY) openFolder(folderOf(folder));
            }}
          />
        )}

        <div className="scroller" ref={scroller} onScroll={onScroll}>
          {data.loading && <div className="waiting" role="status"><Icon name="star" />Getting the list of files</div>}
          {data.error && !data.files.length && (
            <div className="nothing">
              <h2>{online ? "This bucket didn't open" : "You're offline"}</h2>
              <p>{online ? data.error : 'This bucket will open when your connection is back.'}</p>
              <div><button type="button" className="pill ink" onClick={actions.refresh}>Try again</button><a className="pill" href={hrefFor({ page: 'buckets' })}>Choose another bucket</a></div>
            </div>
          )}
          {empty && phone && <div className="nothing"><h2>Add your first file</h2><p>Press Upload, and its link will be right here.</p></div>}
          {!data.loading && data.files.length > 0 && !shown.length && (
            <div className="nothing">
              <h2>{search ? `Nothing called “${search}”` : 'This folder is empty'}</h2>
              <p>{search ? (folder || kind ? 'Only this folder and kind were searched.' : 'Every folder was searched.') : 'Drop files here to add them.'}</p>
              {(folder || kind) && <div><button type="button" className="pill" onClick={() => openFolder('')}>Show every file</button></div>}
            </div>
          )}
          {shown.length > 0 && (
            <FileGrid
              creds={creds} files={shown} current={phone ? wantedFile : (current?.path ?? null)} ticked={tickedPaths} layout={layout} phone={phone} shapeRef={shape}
              onPick={pick} onTick={tick} onOpen={(file) => showFile(file.path, { open: 'preview' })} onDrag={startDrag}
            />
          )}
        </div>

        </>
        )}

        {phone && !several && !history && <div className="thumb-bar">{uploadButton}</div>}
        {showTray && !readOnly && <UploadTray key={folder} creds={creds} uploads={uploads} isPrivate={isPrivate} folder={folder} folders={data.folders} onClose={() => setTrayOpen(false)} onAdd={addFiles} />}
        <NoticeTray />
      </main>

      {phone && (several || (open === 'card' && current)) && <div className={several ? 'sheet low' : 'sheet'}>{card}</div>}
      <DropLayer folder={folder} folders={data.folders} disabled={readOnly || Boolean(open === 'preview' || open === 'edit')} onAdd={addFiles} />

      <Suspense fallback={null}>
        {open === 'preview' && current && (
          <Preview creds={creds} file={current} files={shown} isPrivate={isPrivate} onShow={(file) => go({ ...route, file: file.path }, { replace: true })} onDownload={() => void download(current)} onClose={() => close({ ...route, open: under })} />
        )}
        {open === 'edit' && current && !readOnly && (
          <Editor key={current.sha} creds={creds} file={current} files={data.files} actions={actions} onClose={(path) => close({ ...route, open: under, file: path ?? route.file })} />
        )}
      </Suspense>

      {asking?.what === 'new-folder' && (
        <NameDialog title={folder ? `New folder in ${nameOf(folder)}` : 'New folder'} action="Create" onClose={() => setAsking(null)} onDone={(name) => void newFolder(name)}
          check={(name) => (data.folders.includes(joinPath(folder, name)) || byPath.has(joinPath(folder, name)) ? 'That name is taken.' : null)} />
      )}
      {asking?.what === 'rename-folder' && (
        <NameDialog title={`Rename ${nameOf(folder)}`} action="Rename" start={nameOf(folder)} onClose={() => setAsking(null)} onDone={(name) => changeFolder(joinPath(folderOf(folder), name), 'rename')}
          check={(name) => (name !== nameOf(folder) && data.folders.includes(joinPath(folderOf(folder), name)) ? 'That name is taken.' : null)} />
      )}
      {asking?.what === 'move-folder' && (
        <MoveDialog title={`Move ${nameOf(folder)}`} folders={data.folders.filter((each) => !`${each}/`.startsWith(`${folder}/`))} from={folderOf(folder)} onClose={() => setAsking(null)} onMove={(to) => changeFolder(joinPath(to, nameOf(folder)), 'move')} />
      )}
      {asking?.what === 'move' && (
        <MoveDialog title={`Move ${nameList(asking.files)}`} folders={data.folders} from={asking.files.every((file) => file.folder === asking.files[0].folder) ? asking.files[0].folder : ''} onClose={() => setAsking(null)} onMove={(to) => moveFiles(asking.files, to)} />
      )}
      {asking?.what === 'delete' && (
        <SureDialog title={`Delete ${count(asking.total, 'file')}?`} text="Their links will stop working. You can undo this, or bring them back later from the history." action={`Delete ${count(asking.total, 'file')}`} onClose={() => setAsking(null)}
          onDone={() => {
            const isFolder = asking.items[0]?.type === 'dir';
            doDelete(asking.items, asking.name);
            if (isFolder) openFolder(folderOf(folder));
          }} />
      )}
    </div>
  );
}
