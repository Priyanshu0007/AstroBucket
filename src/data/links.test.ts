import { describe, expect, it } from 'vitest';
import { formatSize, formatWhen } from './format';
import { toFiles } from './files';
import { linkFor, linkNote } from './links';

const bucket = { owner: 'me', repo: 'cdn', branch: 'main' };
const file = (path: string, size = 10) => toFiles([{ path, size, sha: 's', type: 'blob' }])[0];
const base = 'https://cdn.jsdelivr.net/gh/me/cdn@main';

describe('links', () => {
  it('makes one for each kind of use', () => {
    const logo = file('brand/logo.png');
    expect(linkFor(bucket, logo, 'Link')).toBe(`${base}/brand/logo.png`);
    expect(linkFor(bucket, logo, 'Markdown')).toBe(`![logo.png](${base}/brand/logo.png)`);
    expect(linkFor(bucket, logo, 'HTML')).toBe(`<img src="${base}/brand/logo.png" alt="">`);
    expect(linkFor(bucket, logo, 'CSS')).toBe(`url("${base}/brand/logo.png")`);
  });

  it('suits the file', () => {
    expect(linkFor(bucket, file('Gabarito.woff2'), 'CSS')).toBe(`@font-face { font-family: "Gabarito"; src: url("${base}/Gabarito.woff2") format("woff2"); }`);
    expect(linkFor(bucket, file('a.ttf'), 'CSS')).toContain('format("truetype")');
    expect(linkFor(bucket, file('embed.js'), 'HTML')).toBe(`<script src="${base}/embed.js"></script>`);
    expect(linkFor(bucket, file('site.css'), 'HTML')).toBe(`<link rel="stylesheet" href="${base}/site.css">`);
    expect(linkFor(bucket, file('site.css'), 'CSS')).toBe(`@import url("${base}/site.css");`);
    expect(linkFor(bucket, file('demo.mp4'), 'HTML')).toBe(`<video src="${base}/demo.mp4" controls></video>`);
    expect(linkFor(bucket, file('notes.pdf'), 'Markdown')).toBe(`[notes.pdf](${base}/notes.pdf)`);
  });

  it('works for names with spaces, #, %, brackets and quotes', () => {
    const odd = file('my icons/logo #1 100% (new).png');
    expect(linkFor(bucket, odd, 'Link')).toBe(`${base}/my%20icons/logo%20%231%20100%25%20%28new%29.png`);
    expect(linkFor(bucket, file('a [b].pdf'), 'Markdown')).toBe(`[a \\[b\\].pdf](${base}/a%20%5Bb%5D.pdf)`);
    expect(linkFor(bucket, file('"><script>.txt'), 'HTML')).not.toContain('"><script>.txt');
  });

  it('can point at one version for good, and at a branch with a slash', () => {
    expect(linkFor(bucket, file('a.png'), 'Link', 'abc123')).toBe('https://cdn.jsdelivr.net/gh/me/cdn@abc123/a.png');
    expect(linkFor({ ...bucket, branch: 'feat/x' }, file('a.png'), 'Link')).toBe('https://cdn.jsdelivr.net/gh/me/cdn@feat/x/a.png');
  });

  it('says so when a link will not work', () => {
    expect(linkNote(file('a.png'), true)?.broken).toBe(true);
    expect(linkNote(file('a.mp4', 21 * 1024 * 1024), false)?.broken).toBe(true);
    expect(linkNote(file('a.html'), false)?.broken).toBe(false);
    expect(linkNote(file('a.png'), false)).toBeNull();
  });
});

describe('words for sizes and times', () => {
  it('sizes', () => {
    expect([1, 812, 2048, 48 * 1024, 1000 * 1024, 7.4 * 1024 * 1024, 150 * 1024 * 1024].map(formatSize)).toEqual([
      '1 byte', '812 bytes', '2 KB', '48 KB', '1 MB', '7.4 MB', '150 MB',
    ]);
  });

  it('times', () => {
    const now = new Date(2026, 11, 25, 12, 0);
    const at = (...parts: [number, number, number, number]) => formatWhen(new Date(...parts).toISOString(), now);
    expect(at(2026, 11, 25, 9)).toBe('3 hours ago');
    expect(at(2026, 11, 24, 23)).toBe('Yesterday');
    expect(at(2026, 11, 1, 9)).not.toContain('2026');
    expect(at(2025, 11, 1, 9)).toContain('2025');
  });
});
