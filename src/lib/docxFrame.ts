/**
 * docx-preview puts raw text from a document into the page while it draws, and opens web
 * pages embedded in one. Cleaning its output is too late, so it runs in a frame without
 * "allow-same-origin", where it can't reach the app, its storage or the GitHub token.
 */
export const DOCX_SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox';

export type DocxFrameMessage = 'ready' | 'drawn' | 'failed';

const script = (code: string) => `<script>${code.replace(/<\/(script)/gi, '<\\/$1')}</script>`;

/** The page inside the frame. It says "ready", waits for a file, draws it, then says how it went. */
export const docxFrameHtml = (jszip: string, docxPreview: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<base target="_blank">
<style>body { margin: 0; padding: 24px; background: #fff; color: #111; font-family: system-ui, sans-serif; } img { max-width: 100%; }</style>
</head>
<body>
<div id="styles"></div>
<main id="page"></main>
${script(jszip)}
${script(docxPreview)}
${script(`
  addEventListener('message', async (event) => {
    if (event.source !== parent) return;
    try {
      // It empties both of these before drawing, so they are kept apart from the page's own parts.
      await docx.renderAsync(event.data, document.getElementById('page'), document.getElementById('styles'), { inWrapper: false, renderAltChunks: false });
      parent.postMessage('drawn', '*');
    } catch {
      parent.postMessage('failed', '*');
    }
  });
  parent.postMessage('ready', '*');
`)}
</body>
</html>`;
