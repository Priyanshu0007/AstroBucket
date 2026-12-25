import { encodePath } from '../api/client';
import type { BucketFile } from './files';
import { MB } from './format';
import { extensionOf } from './kinds';

export const FORMATS = ['Link', 'Markdown', 'HTML', 'CSS'] as const;
export type Format = (typeof FORMATS)[number];

export interface Bucket {
  owner: string;
  repo: string;
  branch: string;
}

/** jsDelivr won't serve anything larger. */
export const LARGEST_LINK = 20 * MB;
/** jsDelivr's two documents disagree. One says 150 MB for a repo, the other 50 MB. */
export const BUCKET_LIMIT = 150 * MB;
export const BUCKET_CAUTION = 50 * MB;

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Round brackets are allowed in an address, but they end a Markdown link early. */
export const cdnUrl = ({ owner, repo, branch }: Bucket, path: string, version = branch): string =>
  `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${encodePath(version)}/${encodePath(path)}`.replace(/\(/g, '%28').replace(/\)/g, '%29');

const FONT_FORMATS: Record<string, string> = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype', eot: 'embedded-opentype' };

function html(file: BucketFile, url: string): string {
  const extension = extensionOf(file.path);
  if (file.kind === 'image') return `<img src="${url}" alt="">`;
  if (file.kind === 'video') return `<video src="${url}" controls></video>`;
  if (file.kind === 'audio') return `<audio src="${url}" controls></audio>`;
  if (file.kind === 'font') return `<link rel="preload" as="font" type="font/${extension}" href="${url}" crossorigin>`;
  if (extension === 'mjs') return `<script type="module" src="${url}"></script>`;
  if (extension === 'js') return `<script src="${url}"></script>`;
  if (extension === 'css') return `<link rel="stylesheet" href="${url}">`;
  return `<a href="${url}">${escape(file.name)}</a>`;
}

function css(file: BucketFile, url: string): string {
  const extension = extensionOf(file.path);
  if (file.kind === 'font') {
    const family = file.name.slice(0, -extension.length - 1).replace(/["\\]/g, '');
    return `@font-face { font-family: "${family}"; src: url("${url}") format("${FONT_FORMATS[extension] ?? extension}"); }`;
  }
  return extension === 'css' ? `@import url("${url}");` : `url("${url}")`;
}

/** The text to copy for one file. A commit as the version gives a link that never changes. */
export function linkFor(bucket: Bucket, file: BucketFile, format: Format, version?: string): string {
  const url = cdnUrl(bucket, file.path, version);
  if (format === 'Markdown') return `${file.kind === 'image' ? '!' : ''}[${file.name.replace(/([[\]\\])/g, '\\$1')}](${url})`;
  if (format === 'HTML') return html(file, url);
  if (format === 'CSS') return css(file, url);
  return url;
}

export interface LinkNote {
  text: string;
  /** The link can't work at all, so copying it is turned off. */
  broken: boolean;
}

/** What someone should know before they use this link. */
export function linkNote(file: BucketFile, isPrivate: boolean): LinkNote | null {
  if (isPrivate) return { text: "Private, so links won't work", broken: true };
  if (file.size > LARGEST_LINK) return { text: 'Over 20 MB, so the link won\'t work', broken: true };
  if (['html', 'htm'].includes(extensionOf(file.path))) {
    return { text: 'This opens as plain text, not as a web page.', broken: false };
  }
  return null;
}
