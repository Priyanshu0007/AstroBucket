import React, { useEffect, useRef, useState } from 'react';
import { DOCX_SANDBOX, docxFrameHtml } from '../lib/docxFrame';
import type { DocxFrameMessage } from '../lib/docxFrame';

interface DocxPreviewProps {
  docxBlob: Blob | null;
  loading: boolean;
}

/** Loaded as text, only when a Word file is opened. They run inside the frame, never here. */
const loadFramePage = async () => {
  const [jszip, docxPreview] = await Promise.all([
    import('../../node_modules/jszip/dist/jszip.min.js?raw'),
    import('../../node_modules/docx-preview/dist/docx-preview.min.js?raw'),
  ]);
  return docxFrameHtml(jszip.default, docxPreview.default);
};

export const DocxPreview: React.FC<DocxPreviewProps> = ({ docxBlob }) => {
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
    if (!docxBlob || !page) return;
    const onMessage = (event: MessageEvent<DocxFrameMessage>) => {
      const frame = frameRef.current?.contentWindow;
      if (!frame || event.source !== frame) return;
      // The frame has no origin of its own to name, and it only ever gets the file it is showing.
      if (event.data === 'ready') frame.postMessage(docxBlob, '*');
      if (event.data === 'failed') setFailed(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [docxBlob, page]);

  return (
    <div className="preview-docx-container">
      {failed && <p role="alert" style={{ padding: '1.5rem', textAlign: 'center' }}>This Word file couldn't be shown. You can still download it.</p>}
      {!failed && docxBlob && page && (
        <iframe
          ref={frameRef}
          title="Word document"
          sandbox={DOCX_SANDBOX}
          srcDoc={page}
          style={{ width: '100%', height: '100%', minHeight: '70vh', border: 0, background: '#fff' }}
        />
      )}
    </div>
  );
};
