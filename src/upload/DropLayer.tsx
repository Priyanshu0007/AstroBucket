import { useEffect, useState } from 'react';
import { nameOf } from '../data/files';
import { count } from '../data/format';
import { Icon } from '../ui/Icon';
import { fromDrop, fromPaste } from './picked';
import type { Picked } from './picked';

interface DropLayerProps {
  folder: string;
  folders: string[];
  disabled: boolean;
  onAdd: (picked: Picked[], folder: string) => void;
}

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Turns the whole window coral while files are held over it, and takes pasted files too. */
export function DropLayer({ folder, folders, disabled, onAdd }: DropLayerProps) {
  const [held, setHeld] = useState(0);
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    if (disabled) return;
    let depth = 0;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
    const stop = () => {
      depth = 0;
      setHeld(0);
      setTarget(null);
    };
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setHeld(event.dataTransfer!.items.length || 1);
    };
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setTarget((event.target as HTMLElement).closest<HTMLElement>('[data-drop-folder]')?.dataset.dropFolder ?? null);
    };
    const leave = (event: DragEvent) => {
      if (hasFiles(event) && --depth <= 0) stop();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      const into = (event.target as HTMLElement).closest<HTMLElement>('[data-drop-folder]')?.dataset.dropFolder ?? folder;
      stop();
      void fromDrop(event.dataTransfer!).then((picked) => onAdd(picked, into));
    };
    const paste = (event: ClipboardEvent) => {
      if (isTyping(event.target) || !event.clipboardData?.files.length) return;
      event.preventDefault();
      onAdd(fromPaste(event.clipboardData), folder);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
    };
  }, [disabled, folder, onAdd]);

  if (!held) return null;
  const into = target ?? folder;
  const others = ['', ...folders].filter((each) => each !== folder).slice(0, 8);
  return (
    <div className="drop-layer">
      <h2>Let go to add {count(held, 'item')}</h2>
      <p>{into ? `Into the folder ${into}` : 'Into the top of the bucket'}</p>
      <Icon name="logo" />
      {others.length > 0 && (
        <div className="drop-folders">
          {others.map((each) => <span key={each} className="pill" data-drop-folder={each} data-on={target === each || undefined}>{each ? nameOf(each) : 'Top of the bucket'}</span>)}
        </div>
      )}
    </div>
  );
}
