import React, { useMemo } from 'react';
import { renderMarkdown } from '../lib/safeHtml';

interface MarkdownPreviewProps {
  textContent: string;
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ textContent }) => {
  const html = useMemo(() => renderMarkdown(textContent), [textContent]);
  return (
    <div className="preview-markdown-container markdown-body">
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
};
