import DOMPurify from 'dompurify';
import { marked } from 'marked';

const purifier = DOMPurify(window);

purifier.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.hasAttribute('href')) {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

/**
 * Turns Markdown into HTML that is safe to put in the page. Files can come from anyone
 * who can write to the bucket, and this page holds the user's GitHub token.
 */
export const renderMarkdown = (source: string): string =>
  purifier.sanitize(marked.parse(source, { async: false }), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style'],
  });
