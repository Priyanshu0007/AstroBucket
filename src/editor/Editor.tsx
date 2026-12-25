import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { fetchBlob, fileToBase64 } from '../api/client';
import { createBlob } from '../api/commit';
import type { FileChange } from '../api/commit';
import { describeError } from '../api/errors';
import { commitMessage } from '../api/messages';
import type { GithubCredentials } from '../api/types';
import { freeName, nameOf, nameProblem } from '../data/files';
import type { BucketFile } from '../data/files';
import { formatSize } from '../data/format';
import { mediaType } from '../data/kinds';
import type { BucketActions } from '../data/useBucket';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { useSettled } from '../ui/hooks';
import { FULL, calculateNewCropBox, copyName, cropToShape, drawTransformedImage, withFormat } from './transform';
import type { Crop, CropDragOptions, Format } from './transform';
import '../styles/editor.css';

type Drag = CropDragOptions['dragType'];

const SHAPES: { label: string; ratio: number | null }[] = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '16:9', ratio: 16 / 9 },
];
const FORMATS: { label: string; format: Format }[] = [
  { label: 'WebP', format: 'image/webp' },
  { label: 'JPEG', format: 'image/jpeg' },
  { label: 'PNG', format: 'image/png' },
];
const CORNERS: { corner: Drag; name: string }[] = [
  { corner: 'nw', name: 'Top left corner' },
  { corner: 'ne', name: 'Top right corner' },
  { corner: 'sw', name: 'Bottom left corner' },
  { corner: 'se', name: 'Bottom right corner' },
];
/** Browsers give a blank picture above this. */
const LONGEST_SIDE = 16_384;
const NUDGE = 2;

interface EditorProps {
  creds: GithubCredentials;
  file: BucketFile;
  files: BucketFile[];
  actions: BucketActions;
  onClose: (path?: string) => void;
}

const startFormat = (path: string): Format => {
  const type = mediaType(path);
  return type === 'image/jpeg' || type === 'image/png' ? type : 'image/webp';
};

/** Draws the finished picture. JPEG has no see-through parts, so they become white instead of black. */
async function render(image: HTMLImageElement, options: Parameters<typeof drawTransformedImage>[1], format: Format, quality: number): Promise<Blob> {
  const canvas = drawTransformedImage(image, options);
  if (canvas && format === 'image/jpeg') {
    const context = canvas.getContext('2d')!;
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  const blob = await new Promise<Blob | null>((resolve) => (canvas ? canvas.toBlob(resolve, format, quality) : resolve(null)));
  if (!blob) throw new Error("Your browser couldn't make a picture this size.");
  if (blob.type !== format) throw new Error("Your browser can't save this format. Choose JPEG or PNG.");
  return blob;
}

export default function Editor({ creds, file, files, actions, onClose }: EditorProps) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [rotate, setRotate] = useState(0);
  const [flip, setFlip] = useState({ h: false, v: false });
  const [crop, setCrop] = useState<Crop>(FULL);
  const [ratio, setRatio] = useState<number | null>(null);
  /** Null until someone asks for a different size than the crop gives. */
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [locked, setLocked] = useState(true);
  const [format, setFormat] = useState<Format>(startFormat(file.path));
  const [quality, setQuality] = useState(80);
  const [result, setResult] = useState<{ key: string; size?: number; error?: string } | null>(null);
  const [saving, setSaving] = useState<'copy' | 'replace' | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ type: Drag; x: number; y: number; crop: Crop } | null>(null);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    void fetchBlob(creds, file.sha)
      .then(async (blob) => {
        url = URL.createObjectURL(new Blob([blob], { type: mediaType(file.path) }));
        const loaded = new Image();
        loaded.src = url;
        await loaded.decode();
        if (active) setImage(loaded);
      })
      .catch((error: unknown) => active && setProblem(error instanceof DOMException ? "This picture couldn't be read. The file may be damaged." : describeError(error)));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [creds, file.sha, file.path]);

  const sideways = rotate % 180 !== 0;
  const fullWidth = image ? (sideways ? image.naturalHeight : image.naturalWidth) : 1;
  const fullHeight = image ? (sideways ? image.naturalWidth : image.naturalHeight) : 1;
  const natural = { width: Math.max(1, Math.round((crop.width / 100) * fullWidth)), height: Math.max(1, Math.round((crop.height / 100) * fullHeight)) };
  const output = size ?? natural;
  const sizeProblem = output.width < 1 || output.height < 1 ? 'Give it a width and a height.' : Math.max(output.width, output.height) > LONGEST_SIDE ? `The longest side can be ${LONGEST_SIDE.toLocaleString()} pixels.` : null;

  // The turned picture is drawn once per turn. The crop only moves a frame over it.
  const turned = useMemo(() => {
    if (!image) return null;
    const scale = Math.min(1, 1600 / Math.max(fullWidth, fullHeight));
    return drawTransformedImage(image, { rotate, flipH: flip.h, flipV: flip.v, cropBox: FULL, targetWidth: Math.round(fullWidth * scale), targetHeight: Math.round(fullHeight * scale) })?.toDataURL() ?? null;
  }, [image, rotate, flip, fullWidth, fullHeight]);

  const options = { rotate, flipH: flip.h, flipV: flip.v, cropBox: crop, targetWidth: output.width, targetHeight: output.height };
  const key = JSON.stringify([options, format, quality]);
  const settledKey = useSettled(key, 250);
  const latest = useRef({ options, format, quality });
  useEffect(() => {
    latest.current = { options, format, quality };
  });

  useEffect(() => {
    if (!image || sizeProblem) return;
    let active = true;
    const now = latest.current;
    render(image, now.options, now.format, now.quality / 100).then(
      (blob) => active && setResult({ key: settledKey, size: blob.size }),
      (error: Error) => active && setResult({ key: settledKey, error: error.message }),
    );
    return () => {
      active = false;
    };
  }, [image, settledKey, sizeProblem]);

  const changeCrop = (next: Crop) => {
    setCrop(next);
    setSize(null);
  };
  const turn = (by: number) => {
    setRotate((rotate + by + 360) % 360);
    setSize(null);
    // A turned crop frame would point at a different part of the picture, so it starts again.
    setCrop(cropToShape(ratio, fullHeight, fullWidth));
  };
  const resize = (side: 'width' | 'height', text: string) => {
    const value = Math.max(0, Math.round(Number(text) || 0));
    const shape = natural.width / natural.height;
    if (!locked) return setSize({ ...output, [side]: value });
    setSize(side === 'width' ? { width: value, height: Math.round(value / shape) } : { width: Math.round(value * shape), height: value });
  };

  const startDrag = (type: Drag, event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).focus();
    stage.current!.setPointerCapture(event.pointerId);
    drag.current = { type, x: event.clientX, y: event.clientY, crop };
  };
  const moveDrag = (type: Drag, from: Crop, dx: number, dy: number, box: { width: number; height: number }) =>
    changeCrop(calculateNewCropBox({ dragType: type, clientX: dx, clientY: dy, dragStartX: 0, dragStartY: 0, containerRect: box, initialCropBox: from, cropAspectRatio: ratio }));
  const onMove = (event: PointerEvent) => {
    const now = drag.current;
    if (now) moveDrag(now.type, now.crop, event.clientX - now.x, event.clientY - now.y, stage.current!.getBoundingClientRect());
  };
  const nudge = (type: Drag, event: KeyboardEvent) => {
    const by = { ArrowLeft: [-NUDGE, 0], ArrowRight: [NUDGE, 0], ArrowUp: [0, -NUDGE], ArrowDown: [0, NUDGE] }[event.key];
    if (!by) return;
    event.preventDefault();
    event.stopPropagation();
    const box = stage.current!.getBoundingClientRect();
    moveDrag(type, crop, (by[0] / 100) * box.width, (by[1] / 100) * box.height, box);
  };

  const reset = () => {
    setRotate(0);
    setFlip({ h: false, v: false });
    setCrop(FULL);
    setRatio(null);
    setSize(null);
    setLocked(true);
  };

  const replacePath = withFormat(file.path, format);
  const renames = replacePath !== file.path;
  const taken = useMemo(() => new Set(files.map((each) => each.path)), [files]);
  const copyPath = naming?.trim().replace(/^\/+/, '') ?? '';
  const copyProblem = naming === null ? null : (copyPath.split('/').map(nameProblem).find(Boolean) ?? (taken.has(copyPath) ? 'That name is taken.' : null));

  const save = async (as: 'copy' | 'replace') => {
    if (!image || saving) return;
    setSaving(as);
    setProblem(null);
    try {
      const blob = await render(image, options, format, quality / 100);
      const blobSha = await createBlob(creds, await fileToBase64(new File([blob], 'edited')));
      const path = as === 'copy' ? copyPath : replacePath;
      const changes: FileChange[] = [{ path, blobSha, expected: as === 'copy' || renames ? null : file.sha }];
      if (as === 'replace' && renames) changes.push({ path: file.path, blobSha: null, expected: file.sha });
      const saved = await actions.change(
        { changes, message: commitMessage('edit', as === 'copy' ? `Edit ${file.name}, saved as ${nameOf(path)}` : `Edit ${nameOf(path)}`), sizes: new Map([[blobSha, blob.size]]) },
        as === 'copy' ? `Saved ${nameOf(path)}` : `Replaced ${file.name}`,
      );
      if (saved) onClose(path);
      else setProblem("It wasn't saved. Your edit is still here, so you can try again.");
    } catch (error) {
      setProblem(describeError(error));
    } finally {
      setSaving(null);
    }
  };

  const cropped = { left: `${crop.left}%`, top: `${crop.top}%`, width: `${crop.width}%`, height: `${crop.height}%` };
  const fresh = result?.key === key ? result : null;
  const blocked = !image || Boolean(sizeProblem) || saving !== null || Boolean(fresh?.error);

  return (
    <Dialog label={`Edit ${file.name}`} className="full edit" onClose={() => onClose()}>
      <div className="editor">
        <div className="canvas">
          <header>
            <button type="button" className="round" aria-label="Close without saving" onClick={() => onClose()}><Icon name="close" /></button>
            <span className="cut">{file.name}</span>
          </header>
          <div className="stage-space">
            {turned ? (
              <div className="stage" ref={stage} style={{ aspectRatio: `${fullWidth} / ${fullHeight}`, '--shape': fullWidth / fullHeight } as React.CSSProperties} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
                <img src={turned} alt="" draggable={false} />
                <div className="shade"><i style={cropped} /></div>
                <div className="frame" style={cropped} role="group" aria-label="Crop. Use the arrow keys to move it" tabIndex={0} onPointerDown={(event) => startDrag('move', event)} onKeyDown={(event) => nudge('move', event)}>
                  {CORNERS.map(({ corner, name }) => <button key={corner} type="button" className={`corner ${corner}`} aria-label={`${name}. Use the arrow keys to resize`} onPointerDown={(event) => startDrag(corner, event)} onKeyDown={(event) => nudge(corner, event)} />)}
                </div>
              </div>
            ) : !problem && <div className="waiting" role="status"><Icon name="star" />Opening {file.name}</div>}
          </div>
          <div className="turns">
            <button type="button" className="round" aria-label="Rotate left" onClick={() => turn(-90)}><Icon name="rotate" /></button>
            <button type="button" className="round" aria-label="Rotate right" onClick={() => turn(90)}><Icon name="rotate" className="mirror" /></button>
            <button type="button" className="round" aria-label="Flip sideways" aria-pressed={flip.h} onClick={() => setFlip({ ...flip, h: !flip.h })}><Icon name="flip" /></button>
            <button type="button" className="round" aria-label="Flip upside down" aria-pressed={flip.v} onClick={() => setFlip({ ...flip, v: !flip.v })}><Icon name="flip" className="quarter" /></button>
            <button type="button" className="pill" onClick={reset}>Start again</button>
          </div>
        </div>

        <div className="controls">
          <div>
            <h3>Shape</h3>
            <div className="choice" role="group" aria-label="Shape">
              {SHAPES.map((shape) => (
                <button key={shape.label} type="button" aria-pressed={ratio === shape.ratio} onClick={() => { setRatio(shape.ratio); if (shape.ratio) changeCrop(cropToShape(shape.ratio, fullWidth, fullHeight)); }}>{shape.label}</button>
              ))}
            </div>
          </div>
          <div>
            <h3>Size in pixels</h3>
            <div className="sides">
              <input className="field" inputMode="numeric" aria-label="Width" value={output.width || ''} onChange={(event) => resize('width', event.target.value)} />
              <button type="button" className="round" aria-pressed={locked} aria-label={locked ? 'Shape is kept. Let width and height change separately' : 'Keep the shape'} onClick={() => { setLocked(!locked); if (!locked) setSize(null); }}><Icon name={locked ? 'lock' : 'unlock'} /></button>
              <input className="field" inputMode="numeric" aria-label="Height" value={output.height || ''} onChange={(event) => resize('height', event.target.value)} />
            </div>
            {sizeProblem && <p role="alert">{sizeProblem}</p>}
          </div>
          <div>
            <h3>Save as</h3>
            <div className="choice" role="group" aria-label="Save as">
              {FORMATS.map((each) => <button key={each.format} type="button" aria-pressed={format === each.format} onClick={() => setFormat(each.format)}>{each.label}</button>)}
            </div>
          </div>
          <div>
            <h3><label htmlFor="quality">Quality</label>{format !== 'image/png' && <span>{quality}</span>}</h3>
            {format === 'image/png' ? <p>PNG always keeps full quality.</p> : (
              <input id="quality" type="range" min={5} max={100} value={quality} style={{ '--at': (quality - 5) / 95 } as React.CSSProperties} onChange={(event) => setQuality(Number(event.target.value))} />
            )}
          </div>

          <div className="save">
            <b aria-live="polite">{fresh?.size ? formatSize(fresh.size) : fresh?.error ? '' : '…'}</b>
            <p>{fresh?.error ?? `was ${formatSize(file.size)}`}</p>
            {problem && <p className="say" role="alert">{problem}</p>}
            {naming === null ? (
              <>
                <button type="button" className="pill ink wide" disabled={blocked} onClick={() => setNaming(freeName(copyName(replacePath), (path) => taken.has(path)))}>Save copy</button>
                <button type="button" className="pill well wide" disabled={blocked || (renames && taken.has(replacePath))} onClick={() => void save('replace')}>{saving === 'replace' ? 'Saving' : 'Replace original'}</button>
                {renames && <p>{taken.has(replacePath) ? `${nameOf(replacePath)} already exists, so this can't replace the original.` : `Replacing renames it to ${nameOf(replacePath)}, so links to ${file.name} stop working.`}</p>}
              </>
            ) : (
              <form onSubmit={(event) => { event.preventDefault(); if (!copyProblem) void save('copy'); }}>
                <label className="label">Save it as<input className="field" value={naming} autoFocus onChange={(event) => setNaming(event.target.value)} aria-invalid={Boolean(copyProblem)} /></label>
                {copyProblem && <p role="alert">{copyProblem}</p>}
                <button type="submit" className="pill ink wide" disabled={blocked || Boolean(copyProblem)}>{saving === 'copy' ? 'Saving' : 'Save copy'}</button>
                <button type="button" className="pill bare wide" disabled={saving !== null} onClick={() => setNaming(null)}>Back</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
