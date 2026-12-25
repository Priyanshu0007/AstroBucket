import { useEffect, useRef, useState } from 'react';
import { DOCX_SANDBOX, docxFrameHtml } from '../lib/docxFrame';
import type { DocxFrameMessage } from '../lib/docxFrame';

/** Loaded as text, only when a Word file is opened. They run inside the frame, never here. */
const loadFramePage = async () => {
  const [jszip, docxPreview] = await Promise.all([
    import('../../node_modules/jszip/dist/jszip.min.js?raw'),
    import('../../node_modules/docx-preview/dist/docx-preview.min.js?raw'),
  ]);
  return docxFrameHtml(jszip.default, docxPreview.default);
};

export default function Word({ blob }: { blob: Blob }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadFramePage().then(
      (html) => active && setPage(html),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!page) return;
    const onMessage = (event: MessageEvent<DocxFrameMessage>) => {
      const frame = frameRef.current?.contentWindow;
      if (!frame || event.source !== frame) return;
      // The frame has no origin of its own to name, and it only ever gets the file it is showing.
      if (event.data === 'ready') frame.postMessage(blob, '*');
      if (event.data === 'failed') setFailed(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [blob, page]);

  if (failed) return <div className="show-none"><h3>This Word file couldn't be shown</h3><p>You can still download it.</p></div>;
  return page && <iframe ref={frameRef} className="show-page" title="Word document" sandbox={DOCX_SANDBOX} srcDoc={page} />;
}
