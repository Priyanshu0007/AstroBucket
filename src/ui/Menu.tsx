import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface MenuProps {
  label: string;
  className?: string;
  /** What the button shows. */
  button: ReactNode;
  side?: 'left' | 'right';
  children: (close: () => void) => ReactNode;
}

/** A button with a panel under it. Pressing outside or Escape closes it. */
export function Menu({ label, className = 'round', button, side = 'left', children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPress = (event: PointerEvent) => {
      if (!holder.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div className="menu-holder" ref={holder}>
      <button type="button" ref={trigger} className={className} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {button}
      </button>
      {open && <div className={`menu ${side}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
