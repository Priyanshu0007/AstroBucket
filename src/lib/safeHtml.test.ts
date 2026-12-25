import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './safeHtml';

const render = (source: string) => {
  const box = document.createElement('div');
  box.innerHTML = renderMarkdown(source);
  return box;
};

describe('renderMarkdown', () => {
  it.each([
    ['a script', 'hi <script>steal()</script>', 'script'],
    ['a broken image', '<img src=x onerror="steal()">', '[onerror]'],
    ['an svg', '<svg onload="steal()"><circle/></svg>', 'svg, [onload]'],
    ['a frame', '<iframe srcdoc="<script>steal()</script>"></iframe>', 'iframe'],
    ['a fake sign-in form', '<form action="https://evil.example"><button>Sign in</button></form>', 'form, button'],
    ['a stylesheet', '<style>body{display:none}</style>', 'style'],
    ['a cover over the app', '<div style="position:fixed;inset:0">x</div>', '[style]'],
    ['a javascript link', '[go](javascript:steal())', '[href^="javascript"]'],
    ['a disguised javascript link', '<a href="jav&#x09;ascript:steal()">go</a>', 'a[href]'],
    ['a data link', '<a href="data:text/html,<script>steal()</script>">go</a>', 'a[href]'],
  ])('removes %s', (_, source, selector) => {
    expect(render(source).querySelector(selector)).toBeNull();
  });

  it('keeps ordinary Markdown', () => {
    const page = render('# Title\n\n**bold** `code`\n\n| a |\n|---|\n| 1 |\n\n- [x] done\n\n![logo](https://example.com/a.png)\n\n```js\nlet a = "<b>"\n```');
    for (const selector of ['h1', 'strong', 'table td', 'input[type=checkbox][disabled]', 'img[src="https://example.com/a.png"][alt=logo]', 'pre code']) {
      expect(page.querySelector(selector), selector).not.toBeNull();
    }
    expect(page.querySelector('pre code')!.textContent).toBe('let a = "<b>"\n');
  });

  it('opens links in a new tab that has no hold on this one', () => {
    const link = render('[docs](https://example.com)').querySelector('a')!;
    expect(link.getAttribute('href')).toBe('https://example.com');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
  });
});
