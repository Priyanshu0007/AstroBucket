import { useEffect, useState } from 'react';
import { renderMarkdown } from '../lib/safeHtml';

export default function Markdown({ blob }: { blob: Blob }) {
  const [html, setHtml] = useState('');
  useEffect(() => {
    let active = true;
    void blob.text().then((text) => active && setHtml(renderMarkdown(text)));
    return () => {
      active = false;
    };
  }, [blob]);
  return <article className="show-markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
