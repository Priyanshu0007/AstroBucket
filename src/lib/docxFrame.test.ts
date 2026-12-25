import { describe, expect, it } from 'vitest';
import { docxFrameHtml, DOCX_SANDBOX } from './docxFrame';

describe('docxFrameHtml', () => {
  it("can't be closed early by text inside a library", () => {
    const html = docxFrameHtml('var a = "</script><script>steal()";', 'var b = "</SCRIPT >";');
    const page = new DOMParser().parseFromString(html, 'text/html');
    const [first, second, ...rest] = [...page.querySelectorAll('script')].map((element) => element.textContent);
    expect(first).toBe('var a = "<\\/script><script>steal()";');
    expect(second).toBe('var b = "<\\/SCRIPT >";');
    expect(rest).toHaveLength(1);
  });

  it('keeps library text with $ signs as it is', () => {
    expect(docxFrameHtml("x.replace(/a/,'$&$1')", '')).toContain("x.replace(/a/,'$&$1')");
  });

  it('never opens web pages embedded in a document', () => {
    expect(docxFrameHtml('', '')).toContain('renderAltChunks: false');
  });

  it('keeps the frame apart from the app', () => {
    expect(DOCX_SANDBOX.split(' ')).not.toContain('allow-same-origin');
    expect(DOCX_SANDBOX.split(' ')).not.toContain('allow-top-navigation');
  });
});
