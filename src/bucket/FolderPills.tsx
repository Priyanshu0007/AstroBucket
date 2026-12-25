import { useState } from 'react';
import type { DragEvent } from 'react';
import { folderOf, nameOf, subfoldersOf } from '../data/files';
import type { SortKey } from '../data/files';
import { setPrefs, usePrefs } from '../data/prefs';
import { Icon } from '../ui/Icon';
import { Menu } from '../ui/Menu';
import { DRAG_TYPE } from './FileGrid';

interface FolderPillsProps {
  folders: string[];
  folder: string;
  onOpen: (folder: string) => void;
  onNew: () => void;
  onDropFiles: (folder: string) => void;
  onRename: () => void;
  onMove: () => void;
  onZip: () => void;
  onDelete: () => void;
}

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'size', label: 'Size' },
  { key: 'kind', label: 'Kind' },
];

export function FolderPills({ folders, folder, onOpen, onNew, onDropFiles, onRename, onMove, onZip, onDelete }: FolderPillsProps) {
  const { layout, sort } = usePrefs();
  const [target, setTarget] = useState<string | null>(null);

  const catches = (path: string) => ({
    'data-drop': target === path || undefined,
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setTarget(path);
    },
    onDragLeave: () => setTarget(null),
    onDrop: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
      event.preventDefault();
      setTarget(null);
      onDropFiles(path);
    },
  });

  const trail = folder ? folder.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/')) : [];

  return (
    <div className="folders">
      <nav className="folder-row" aria-label="Folders">
        <button type="button" className="pill" aria-current={!folder || undefined} onClick={() => onOpen('')} {...catches('')}>All</button>
        {trail.map((path) => (
          <button key={path} type="button" className="pill" aria-current={path === folder || undefined} onClick={() => onOpen(path)} {...catches(path)}>
            {path === folder && <Icon name="folder" />}
            {nameOf(path)}
          </button>
        ))}
        {trail.length > 0 && subfoldersOf(folders, folder).length > 0 && <Icon name="right" className="quiet" />}
        {subfoldersOf(folders, folder).map((path) => (
          <button key={path} type="button" className="pill" onClick={() => onOpen(path)} {...catches(path)}>{nameOf(path)}</button>
        ))}
        <button type="button" className="round" aria-label={folder ? `New folder in ${nameOf(folder)}` : 'New folder'} title="New folder" onClick={onNew}><Icon name="plus" /></button>
      </nav>
      {folder && (
        <Menu label={`More for the folder ${nameOf(folder)}`} button={<Icon name="more" />} side="right">
          {(close) => {
            const choose = (run: () => void) => () => {
              close();
              run();
            };
            return (
              <>
                <button type="button" className="row" onClick={choose(onRename)}><Icon name="pen" />Rename folder</button>
                <button type="button" className="row" onClick={choose(onMove)}><Icon name="move" />Move folder</button>
                <button type="button" className="row" onClick={choose(onZip)}><Icon name="zip" />Download as ZIP</button>
                <button type="button" className="row" onClick={choose(onDelete)}><Icon name="bin" />Delete folder</button>
                {folderOf(folder) !== folder && <button type="button" className="row" onClick={choose(() => onOpen(folderOf(folder)))}><Icon name="left" />Go up</button>}
              </>
            );
          }}
        </Menu>
      )}
      {layout === 'list' && (
        <Menu label={`Sorted by ${sort}. Change the order`} className="pill" button={<>{SORTS.find((each) => each.key === sort)?.label}<Icon name="down" /></>} side="right">
          {(close) =>
            SORTS.map(({ key, label }) => (
              <button key={key} type="button" className="row" aria-current={sort === key} onClick={() => { setPrefs({ sort: key }); close(); }}>
                {key === 'size' ? 'Size, largest first' : label}
              </button>
            ))
          }
        </Menu>
      )}
      <button type="button" className="round" aria-label={layout === 'list' ? 'Show as grid' : 'Show as list'} onClick={() => setPrefs({ layout: layout === 'list' ? 'grid' : 'list' })}>
        <Icon name={layout === 'list' ? 'grid' : 'list'} />
      </button>
    </div>
  );
}
