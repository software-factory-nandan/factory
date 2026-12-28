// The little Markdown that Bob's pull requests and notes use, as Carbon's own elements: headings, lists with check marks,
// code, bold and links. Everything is text to React, so nothing in it can run.
import type { ReactNode } from 'react';
import { CodeSnippet, Link } from '@carbon/react';

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\[[^\]]+\]\(https:\/\/[^)\s]+\))/;
function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return part.replace(/\\([^\w\s])/g, '$1');
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**')) return <strong key={i}>{inline(part.slice(2, -2))}</strong>;
    if (part.startsWith('~~')) return <s key={i}>{inline(part.slice(2, -2))}</s>;
    const [, label, href] = /^\[([^\]]+)\]\((.+)\)$/.exec(part)!;
    return <Link key={i} inline href={href} target="_blank" rel="noreferrer">{inline(label)}</Link>;
  });
}

export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let items: ReactNode[] = [];
  let lines: string[] = [];
  const flush = () => {
    if (items.length) out.push(<ul key={out.length}>{items}</ul>);
    if (lines.length) out.push(<p key={out.length}>{inline(lines.join(' '))}</p>);
    items = []; lines = [];
  };
  // Code between fences is every second part.
  text.split(/^```.*$\n?/m).forEach((part, i) => {
    if (i % 2) { flush(); out.push(<CodeSnippet key={out.length} type="multi" wrapText feedback="Copied">{part.trimEnd()}</CodeSnippet>); return; }
    for (const line of part.split('\n')) {
      const heading = /^#{1,6}\s+(.*)/.exec(line);
      const item = /^\s*(?:[-*]|\d+\.)\s+(?:\[([ xX])\]\s+)?(.*)/.exec(line);
      if (heading) { flush(); out.push(<h2 key={out.length}>{inline(heading[1])}</h2>); }
      else if (item) { if (lines.length) flush(); items.push(<li key={items.length} className={item[1] ? 'markdown__check' : undefined}>{item[1] && <span>{item[1] === ' ' ? '☐' : '☑'}</span>}<span>{inline(item[2])}</span></li>); }
      else if (!line.trim()) flush();
      else { if (items.length) flush(); lines.push(line.replace(/^>\s?/, '')); }
    }
  });
  flush();
  return <div className="markdown">{out}</div>;
}
