import { useEffect, useState } from 'react';
import { clearNotice, useNotice } from '../data/notice';
import { Icon } from './Icon';

const STAYS = 9000;

/** What just happened, with the button that takes it back. Problems and questions stay until answered. */
export function NoticeTray() {
  const notice = useNotice();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!notice || notice.tone !== 'done' || held) return;
    const timer = setTimeout(() => clearNotice(notice.id), STAYS);
    return () => clearTimeout(timer);
  }, [notice, held]);

  return (
    <div className="notice-place" role={notice?.tone === 'done' ? 'status' : 'alert'}>
      {notice && (
        <div
          key={notice.id}
          className={`notice ${notice.tone}`}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <span>{notice.text}</span>
          {notice.actions?.map(({ label, run }) => (
            <button key={label} type="button" className="notice-do" onClick={() => { clearNotice(notice.id); run(); }}>{label}</button>
          ))}
          {notice.tone !== 'ask' && <button type="button" className="notice-close" aria-label="Dismiss" onClick={() => clearNotice(notice.id)}><Icon name="close" /></button>}
        </div>
      )}
    </div>
  );
}
