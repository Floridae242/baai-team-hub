// The small format people may use in AAR text: "## " subheading, "- " list item, **bold**. Everything else is text,
// so nothing typed is ever read as HTML. The old screen's twin is `richText` in ui/knowledge/knowledge.js.
import type { ReactNode } from 'react';

const inline = (text: string): ReactNode[] =>
  text.split(/\*\*([^*\n]+)\*\*/g).map((part, index) => index % 2 ? <strong key={index}>{part}</strong> : part);

type Block = { kind: 'p' | 'ul' | 'h3'; lines: string[] };

const blocks = (copy: string): Block[] => copy.split('\n').reduce<Block[]>((done, line) => {
  const kind = line.startsWith('## ') ? 'h3' : line.startsWith('- ') ? 'ul' : 'p';
  const text = kind === 'h3' ? line.slice(3) : kind === 'ul' ? line.slice(2) : line;
  const last = done.at(-1);
  return last && last.kind === kind && kind !== 'h3'
    ? [...done.slice(0, -1), { kind, lines: [...last.lines, text] }]
    : [...done, { kind, lines: [text] }];
}, []);

export const RichText = ({ copy }: { copy: string }) => <>{blocks(copy).map((block, index) =>
  block.kind === 'h3' ? <h3 key={index}>{inline(block.lines[0] ?? '')}</h3> :
    block.kind === 'ul' ? <ul key={index} className="knowledge-list-items">{block.lines.map((line, item) => <li key={item}>{inline(line)}</li>)}</ul> :
      <p key={index} className="knowledge-prose">{inline(block.lines.join('\n'))}</p>)}</>;
