import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface DialogProps {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}

/** The browser's own dialog, which keeps the keyboard inside it and gives focus back after. */
export function Dialog({ label, onClose, className = 'box', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // A layout effect closes it while it's still on the page, which is when browsers give focus back.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        // Browsers close a dialog after a second Escape, whatever the app says.
        const dialog = ref.current;
        if (!dialog || dialog.open) return;
        onClose();
        requestAnimationFrame(() => {
          if (ref.current === dialog && !dialog.open) dialog.showModal();
        });
      }}
      onClick={(event) => {
        if (event.target === ref.current && className === 'box') onClose();
      }}
    >
      {children}
    </dialog>
  );
}
