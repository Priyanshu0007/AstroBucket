import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, RefObject } from 'react';
import type { GithubCredentials } from '../api/types';
import type { BucketFile } from '../data/files';
import { formatSize } from '../data/format';
import { Icon } from '../ui/Icon';
import { Picture } from '../ui/Picture';
import { gridShape, visibleRange } from './window';
import type { GridShape } from './window';

export const DRAG_TYPE = 'application/x-astrobucket-files';

interface TileProps {
  creds: GithubCredentials;
  file: BucketFile;
  on: boolean;
  ticked: boolean;
  focusable: boolean;
  list: boolean;
  onPick: (file: BucketFile, event: MouseEvent) => void;
  onTick: (file: BucketFile) => void;
  onOpen: (file: BucketFile) => void;
  onDrag: (file: BucketFile, data: DataTransfer) => void;
}

const Tile = memo(function Tile({ creds, file, on, ticked, focusable, list, onPick, onTick, onOpen, onDrag }: TileProps) {
  return (
    <div className="file">
      <button
        type="button"
        className="file-main"
        data-path={file.path}
        aria-pressed={on}
        aria-label={`${file.name}, ${formatSize(file.size)}`}
        title={file.path}
        tabIndex={focusable ? 0 : -1}
        draggable
        onDragStart={(event) => onDrag(file, event.dataTransfer)}
        onClick={(event) => onPick(file, event)}
        onDoubleClick={() => onOpen(file)}
      >
        <span className="thumb"><Picture creds={creds} file={file} /></span>
        <span className="file-name cut">{file.name}</span>
        {list && <span className="file-folder cut">{file.folder}</span>}
        {list && <span className="file-size">{formatSize(file.size)}</span>}
      </button>
      <button type="button" className="tick" aria-pressed={ticked} aria-label={`Select ${file.name}`} tabIndex={focusable ? 0 : -1} onClick={() => onTick(file)}>
        <Icon name="check" />
      </button>
    </div>
  );
});

/** Its parent is the element that scrolls. */
interface FileGridProps extends Omit<TileProps, 'file' | 'on' | 'ticked' | 'focusable' | 'list'> {
  files: BucketFile[];
  current: string | null;
  ticked: Set<string>;
  layout: 'grid' | 'list';
  phone: boolean;
  /** Filled in here, for the arrow keys. */
  shapeRef: RefObject<GridShape>;
}

export function FileGrid({ files, current, ticked, layout, phone, shapeRef, ...tile }: FileGridProps) {
  const holder = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 900, height: 900, top: 0 });

  useLayoutEffect(() => {
    // Found from here, because a parent's own ref isn't filled in yet when both appear together.
    const element = holder.current!.parentElement!;
    const measure = () => {
      const next = { width: holder.current?.clientWidth ?? 0, height: element.clientHeight, top: element.scrollTop };
      setBox((now) => (now.width === next.width && now.height === next.height && Math.abs(now.top - next.top) < 24 ? now : next));
    };
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => {
      watcher.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, []);

  const size = gridShape(box.width, layout, phone);
  useEffect(() => {
    shapeRef.current = size;
  });

  const { from, to, before, total } = visibleRange(files.length, size, box.top, box.height);
  const focusable = files.some((file) => file.path === current) ? current : files[0]?.path;

  return (
    <div ref={holder} className={`files ${layout} ${ticked.size ? 'picking' : ''}`} style={{ height: total }} role="group" aria-label={`${files.length} files`}>
      <div className="files-shown" style={{ transform: `translateY(${before}px)`, gridTemplateColumns: `repeat(${size.columns}, minmax(0, 1fr))`, gridAutoRows: size.rowHeight }}>
        {files.slice(from, to).map((file) => (
          <Tile
            key={file.path}
            file={file}
            on={ticked.size ? ticked.has(file.path) : file.path === current}
            ticked={ticked.has(file.path)}
            focusable={file.path === focusable}
            list={layout === 'list'}
            {...tile}
          />
        ))}
      </div>
    </div>
  );
}
