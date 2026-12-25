import { FORMATS, linkFor, linkNote } from '../data/links';
import type { Bucket } from '../data/links';
import type { BucketFile } from '../data/files';
import { setPrefs, usePrefs } from '../data/prefs';
import { Icon } from '../ui/Icon';
import { useCopy } from '../ui/hooks';

export function FormatPicker() {
  const { format } = usePrefs();
  return (
    <div className="formats" role="group" aria-label="Link type">
      {FORMATS.map((each) => (
        <button key={each} type="button" aria-pressed={each === format} onClick={() => setPrefs({ format: each })}>{each}</button>
      ))}
    </div>
  );
}

/** The link for one file, the kinds it comes in, and the button that copies it. */
export function LinkControls({ bucket, file, isPrivate }: { bucket: Bucket; file: BucketFile; isPrivate: boolean }) {
  const { format } = usePrefs();
  const { copied, copy } = useCopy();
  const note = linkNote(file, isPrivate);
  const link = linkFor(bucket, file, format);

  return (
    <>
      <FormatPicker />
      <div className="link" tabIndex={-1}><span>{link}</span></div>
      <button type="button" className={`pill ink copy ${copied === link ? 'copied' : ''}`} disabled={note?.broken} onClick={() => copy(link, link)} data-copy>
        <Icon name="star" className="star" />
        <span>{copied === link ? 'Copied' : format === 'Link' ? 'Copy link' : `Copy ${format}`}</span>
      </button>
      {note && <p className={note.broken ? 'say' : 'aside'}>{note.text}</p>}
      <span className="hidden" role="status">{copied ? 'Copied' : ''}</span>
    </>
  );
}
