import { Fragment, type ReactNode } from 'react';

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(text.slice(lastIdx, match.index));
    }
    if (match[2] !== undefined && match[3] !== undefined) {
      const label = match[2];
      const href = match[3].trim();
      if (isSafeHttpUrl(href)) {
        tokens.push(
          <a
            key={`${keyPrefix}-a-${idx++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline hover:text-accent/80"
          >
            {label}
          </a>,
        );
      } else {
        tokens.push(label);
      }
    } else if (match[4] !== undefined) {
      tokens.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="rounded-xs border border-border bg-icon-bg px-1.5 py-0.5 font-mono text-xs text-accent"
        >
          {match[4]}
        </code>,
      );
    } else if (match[5] !== undefined) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-bold text-main">
          {match[5]}
        </strong>,
      );
    } else if (match[6] !== undefined) {
      tokens.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {match[6]}
        </em>,
      );
    }
    lastIdx = pattern.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push(text.slice(lastIdx));
  }

  return tokens;
}

export function MarkdownView({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].startsWith('```')) {
        i += 1;
      }
      blocks.push(
        <pre
          key={`b-${blockKey++}`}
          className="mc-slot overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-main"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h3 key={`b-${blockKey++}`} className="pt-2 text-lg font-extrabold text-main">
          {renderInline(line.slice(4), `h3-${blockKey}`)}
        </h3>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h2
          key={`b-${blockKey++}`}
          className="border-b border-border pb-1.5 pt-3 text-xl font-black text-main"
        >
          {renderInline(line.slice(3), `h2-${blockKey}`)}
        </h2>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('# ')) {
      blocks.push(
        <h1
          key={`b-${blockKey++}`}
          className="border-b-2 border-border pb-2 pt-2 text-2xl font-black text-main"
        >
          {renderInline(line.slice(2), `h1-${blockKey}`)}
        </h1>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(lines[i].slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`b-${blockKey++}`}
          className="border-l-4 border-accent bg-icon-bg/50 px-4 py-2 text-base text-muted"
        >
          {quoteLines.map((q, qi) => (
            <Fragment key={qi}>
              {qi > 0 && <br />}
              {renderInline(q, `q-${blockKey}-${qi}`)}
            </Fragment>
          ))}
        </blockquote>,
      );
      continue;
    }

    if (/^[-*] /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*] /.test(lines[i])) {
        items.push(lines[i].slice(2));
        i += 1;
      }
      blocks.push(
        <ul key={`b-${blockKey++}`} className="list-disc space-y-1 pl-6 text-base text-muted">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${blockKey}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\. /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\. /, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`b-${blockKey++}`} className="list-decimal space-y-1 pl-6 text-base text-muted">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${blockKey}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('```') &&
      !lines[i].startsWith('> ') &&
      !/^[-*] /.test(lines[i]) &&
      !/^\d+\. /.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`b-${blockKey++}`} className="text-base leading-relaxed text-muted">
        {renderInline(paraLines.join(' '), `p-${blockKey}`)}
      </p>,
    );
  }

  return <div className="space-y-3">{blocks}</div>;
}
